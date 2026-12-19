import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions, isAdmin } from "@/lib/auth";
import { finalOptionTextKey, normalizeFinalOptionText } from "@/lib/final-options";
import { prisma } from "@/lib/prisma";
import { isFinalOptionsPublished } from "@/lib/voting";

class OptionCorrectionError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

type Correction = { type: "rename"; name: string } | { type: "delete" };

async function correctOption(optionId: string, correction: Correction) {
  try {
    await prisma.$transaction(
      async (tx) => {
        const config = await tx.votingConfig.findUnique({ where: { id: "default" } });
        if (!isFinalOptionsPublished(config ?? { finalOptionsPublishedAt: null })) {
          throw new OptionCorrectionError("La votación final todavía no está publicada.", 409);
        }

        const option = await tx.finalVoteOption.findUnique({
          where: { id: optionId },
          include: { category: { select: { type: true } } },
        });
        if (!option) {
          throw new OptionCorrectionError("La opción no existe.", 404);
        }

        const voteCount = await tx.finalVote.count({ where: { categoryId: option.categoryId } });
        if (voteCount > 0) {
          throw new OptionCorrectionError(
            "No se puede modificar la opción porque ya hay votos registrados en esta categoría.",
            409
          );
        }

        if (correction.type === "delete") {
          await tx.finalVoteOption.delete({ where: { id: optionId } });
          return;
        }

        const isText = option.category.type === "TEXT" || option.category.type === "TEXT3";
        if (!isText) {
          throw new OptionCorrectionError("Solo se puede editar el nombre de opciones de texto.", 400);
        }

        const textValue = normalizeFinalOptionText(correction.name);
        if (!textValue) {
          throw new OptionCorrectionError("El nombre de la opción no puede estar vacío.", 400);
        }

        const siblings = await tx.finalVoteOption.findMany({
          where: { categoryId: option.categoryId, id: { not: optionId } },
          select: { textValue: true },
        });
        if (siblings.some((sibling) => finalOptionTextKey(sibling.textValue) === finalOptionTextKey(textValue))) {
          throw new OptionCorrectionError("Ya existe una opción con ese nombre en esta categoría.", 409);
        }

        await tx.finalVoteOption.update({ where: { id: optionId }, data: { textValue } });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof OptionCorrectionError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2034") {
        return NextResponse.json(
          { error: "La votación cambió mientras se corregía la opción. Recargá y volvé a intentarlo." },
          { status: 409 }
        );
      }
      if (error.code === "P2025") {
        return NextResponse.json({ error: "La opción ya no existe." }, { status: 404 });
      }
    }
    throw error;
  }
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  if (!isAdmin(session.user.email)) return NextResponse.json({ error: "No autorizado." }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const name = typeof body.textValue === "string" ? body.textValue : "";
  return correctOption(params.id, { type: "rename", name });
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  if (!isAdmin(session.user.email)) return NextResponse.json({ error: "No autorizado." }, { status: 403 });

  return correctOption(params.id, { type: "delete" });
}
