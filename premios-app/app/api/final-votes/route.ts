import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ensureFinalVoteSnapshot, getVotingConfig, isFinalVotingOpen } from "@/lib/voting";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  const config = await getVotingConfig();
  if (!isFinalVotingOpen(config)) {
    return NextResponse.json({ error: "La votación final no está habilitada." }, { status: 403 });
  }

  const votes = await prisma.finalVote.findMany({
    where: { userId: (session.user as any).id },
    select: { categoryId: true, selectedOptionId: true, selectedText: true },
  });

  return NextResponse.json(votes);
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  const config = await getVotingConfig();
  if (!isFinalVotingOpen(config)) {
    return NextResponse.json({ error: "La votación final no está habilitada." }, { status: 403 });
  }

  const userId = (session.user as any).id;
  const body = await req.json().catch(() => ({}));
  const categoryId = typeof body.categoryId === "string" ? body.categoryId : undefined;
  const selectedOptionId = typeof body.selectedOptionId === "string" ? body.selectedOptionId : null;
  const selectedText = typeof body.selectedText === "string" ? body.selectedText.trim() : null;

  if (!categoryId) {
    return NextResponse.json({ error: "Falta indicar la categoría." }, { status: 400 });
  }

  const category = await prisma.category.findUnique({ where: { id: categoryId } });
  if (!category) {
    return NextResponse.json({ error: "Categoría inexistente." }, { status: 404 });
  }

  const isTextType = category.type === "TEXT" || category.type === "TEXT3";
  if (isTextType) {
    if (!selectedText || selectedOptionId) {
      return NextResponse.json({ error: "Debés seleccionar una opción válida." }, { status: 400 });
    }
  } else {
    if (!selectedOptionId || selectedText) {
      return NextResponse.json({ error: "Debés seleccionar una opción válida." }, { status: 400 });
    }
  }

  // Asegura snapshot (idempotente). Recomendado generarlo desde admin antes de abrir la final.
  await ensureFinalVoteSnapshot();

  if (selectedOptionId) {
    const option = await prisma.finalVoteOption.findUnique({ where: { id: selectedOptionId } });
    if (!option || option.categoryId !== categoryId) {
      return NextResponse.json({ error: "La opción seleccionada no es válida." }, { status: 400 });
    }
    if (isTextType || !option.fileUrl) {
      return NextResponse.json({ error: "La opción seleccionada no es válida." }, { status: 400 });
    }
  } else {
    const option = await prisma.finalVoteOption.findFirst({
      where: { categoryId, textValue: selectedText! },
    });
    if (!option) {
      return NextResponse.json({ error: "La opción seleccionada no es válida." }, { status: 400 });
    }
  }

  const vote = await prisma.finalVote.upsert({
    where: { userId_categoryId: { userId, categoryId } },
    update: { selectedOptionId, selectedText: isTextType ? selectedText : null },
    create: { userId, categoryId, selectedOptionId, selectedText: isTextType ? selectedText : null },
    select: { categoryId: true, selectedOptionId: true, selectedText: true },
  });

  return NextResponse.json(vote);
}
