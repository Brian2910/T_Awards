import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions, isAdmin } from "@/lib/auth";
import {
  assertUniqueFileOption,
  assertUniqueTextOption,
  ensureEditablePublishedCategory,
  FinalOptionAdminError,
  requireFinalOptionText,
} from "@/lib/final-options";
import { prisma } from "@/lib/prisma";

async function addOption(categoryId: string, textInput: string, fileInput: string | null) {
  try {
    await prisma.$transaction(
      async (tx) => {
        const category = await ensureEditablePublishedCategory(tx, categoryId);
        const isText = category.type === "TEXT" || category.type === "TEXT3";
        const existing = await tx.finalVoteOption.findMany({
          where: { categoryId },
          select: { textValue: true, fileUrl: true },
        });
        const last = await tx.finalVoteOption.findFirst({
          where: { categoryId },
          orderBy: { sortOrder: "desc" },
          select: { sortOrder: true },
        });
        const sortOrder = last ? last.sortOrder + 1 : 0;

        if (isText) {
          if (fileInput) {
            throw new FinalOptionAdminError("Las categorías de texto no admiten archivos.", 400);
          }
          const textValue = requireFinalOptionText(textInput);
          assertUniqueTextOption(existing, textValue);
          await tx.finalVoteOption.create({
            data: { categoryId, textValue, sortOrder, proposalCount: 0, isManual: true },
          });
          return;
        }

        if (textInput.trim()) {
          throw new FinalOptionAdminError("Las categorías de imagen/audio no admiten nombre de texto.", 400);
        }
        if (!fileInput) {
          throw new FinalOptionAdminError("Esta categoría requiere un archivo.", 400);
        }

        assertUniqueFileOption(existing, fileInput);
        const proposal = await tx.vote.findFirst({
          where: { categoryId, fileUrl: fileInput },
          orderBy: { createdAt: "asc" },
          select: { id: true },
        });
        if (!proposal) {
          throw new FinalOptionAdminError(
            "El archivo no pertenece a las propuestas preliminares de esta categoría.",
            400
          );
        }

        const proposalCount = await tx.vote.count({ where: { categoryId, fileUrl: fileInput } });
        await tx.finalVoteOption.create({
          data: {
            categoryId,
            fileUrl: fileInput,
            sourceVoteId: proposal.id,
            sortOrder,
            proposalCount,
            isManual: false,
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof FinalOptionAdminError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json(
        { error: "La votación cambió mientras se agregaba la opción. Recargá y volvé a intentarlo." },
        { status: 409 }
      );
    }
    throw error;
  }
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  if (!isAdmin(session.user.email)) return NextResponse.json({ error: "No autorizado." }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const categoryId = typeof body.categoryId === "string" ? body.categoryId : "";
  const textInput = typeof body.textValue === "string" ? body.textValue : "";
  const fileInput = typeof body.fileUrl === "string" ? body.fileUrl.trim() : null;

  return addOption(categoryId, textInput, fileInput);
}
