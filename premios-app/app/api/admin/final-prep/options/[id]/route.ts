import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions, isAdmin } from "@/lib/auth";
import {
  assertUniqueTextOption,
  ensureEditablePublishedCategory,
  FinalOptionAdminError,
  requireFinalOptionText,
} from "@/lib/final-options";
import { prisma } from "@/lib/prisma";

type Correction = { type: "rename"; name: string } | { type: "delete" };

async function correctOption(optionId: string, correction: Correction) {
  try {
    await prisma.$transaction(
      async (tx) => {
        const option = await tx.finalVoteOption.findUnique({
          where: { id: optionId },
          select: { id: true, categoryId: true },
        });
        if (!option) {
          throw new FinalOptionAdminError("La opción no existe.", 404);
        }

        const category = await ensureEditablePublishedCategory(tx, option.categoryId);

        if (correction.type === "delete") {
          await tx.finalVoteOption.delete({ where: { id: optionId } });
          return;
        }

        const isText = category.type === "TEXT" || category.type === "TEXT3";
        if (!isText) {
          throw new FinalOptionAdminError("Solo se puede editar el nombre de opciones de texto.", 400);
        }

        const textValue = requireFinalOptionText(correction.name);
        const siblings = await tx.finalVoteOption.findMany({
          where: { categoryId: option.categoryId, id: { not: optionId } },
          select: { textValue: true },
        });
        assertUniqueTextOption(siblings, textValue);

        await tx.finalVoteOption.update({ where: { id: optionId }, data: { textValue } });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof FinalOptionAdminError) {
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
