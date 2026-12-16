import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { put } from "@vercel/blob";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getVotingConfig, isPreliminaryVotingOpen } from "@/lib/voting";
import { isStickerCategory, stickerFileName, validateStickerImageFile } from "@/lib/media";

// GET /api/votes -> votos ya emitidos por el usuario logueado, con el contenido
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  const votes = await prisma.vote.findMany({
    where: { userId: (session.user as any).id },
    select: {
      categoryId: true,
      textAnswer: true,
      textAnswer2: true,
      textAnswer3: true,
      fileUrl: true,
    },
  });

  return NextResponse.json(votes);
}

// POST /api/votes -> registra un voto nuevo
export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }
  const config = await getVotingConfig();
  if (!isPreliminaryVotingOpen(config)) {
    return NextResponse.json({ error: "La votación preliminar ya finalizó." }, { status: 403 });
  }
  const userId = (session.user as any).id;

  const formData = await req.formData();
  const categoryId = formData.get("categoryId") as string | null;
  const textAnswer = formData.get("textAnswer") as string | null;
  const textAnswer2 = formData.get("textAnswer2") as string | null;
  const textAnswer3 = formData.get("textAnswer3") as string | null;
  const file = formData.get("file") as File | null;

  if (!categoryId) {
    return NextResponse.json({ error: "Falta indicar la categoría." }, { status: 400 });
  }

  const category = await prisma.category.findUnique({ where: { id: categoryId } });
  if (!category) {
    return NextResponse.json({ error: "Categoría inexistente." }, { status: 404 });
  }

  const already = await prisma.vote.findUnique({
    where: { userId_categoryId: { userId, categoryId } },
  });
  if (already) {
    return NextResponse.json({ error: "Ya votaste en esta categoría." }, { status: 409 });
  }

  const isTextType = category.type === "TEXT" || category.type === "TEXT3";

  let fileUrl: string | undefined;
  if (file && !isTextType) {
    if (isStickerCategory(category)) {
      if (file.size <= 0) {
        return NextResponse.json({ error: "El archivo está vacío." }, { status: 400 });
      }
      const valid = await validateStickerImageFile(file);
      if (!valid.ok) {
        return NextResponse.json({ error: valid.error }, { status: 400 });
      }
      const safeName = stickerFileName(file.name, valid.sniffed);
      const blob = await put(`votes/${userId}/${categoryId}-${Date.now()}-${safeName}`, file, {
        access: "public",
        contentType: valid.sniffed.mime,
      });
      fileUrl = blob.url;
    } else {
      const blob = await put(`votes/${userId}/${categoryId}-${file.name}`, file, { access: "public" });
      fileUrl = blob.url;
    }
  }

  if (category.type === "TEXT" && !textAnswer) {
    return NextResponse.json({ error: "Esta categoría requiere una respuesta de texto." }, { status: 400 });
  }
  if (category.type === "TEXT3" && (!textAnswer || !textAnswer2 || !textAnswer3)) {
    return NextResponse.json({ error: "Esta categoría requiere completar los 3 campos de texto." }, { status: 400 });
  }
  if (!isTextType && !fileUrl) {
    return NextResponse.json({ error: "Esta categoría requiere subir un archivo." }, { status: 400 });
  }

  const vote = await prisma.vote.create({
    data: {
      userId,
      categoryId,
      textAnswer: textAnswer ?? undefined,
      textAnswer2: category.type === "TEXT3" ? textAnswer2 ?? undefined : undefined,
      textAnswer3: category.type === "TEXT3" ? textAnswer3 ?? undefined : undefined,
      fileUrl,
    },
  });

  return NextResponse.json(vote);
}

// PUT /api/votes -> edita un voto ya existente.
export async function PUT(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }
  const config = await getVotingConfig();
  if (!isPreliminaryVotingOpen(config)) {
    return NextResponse.json({ error: "La votación preliminar ya finalizó." }, { status: 403 });
  }
  const userId = (session.user as any).id;

  const formData = await req.formData();
  const categoryId = formData.get("categoryId") as string | null;
  const textAnswer = formData.get("textAnswer") as string | null;
  const textAnswer2 = formData.get("textAnswer2") as string | null;
  const textAnswer3 = formData.get("textAnswer3") as string | null;
  const file = formData.get("file") as File | null;

  if (!categoryId) {
    return NextResponse.json({ error: "Falta indicar la categoría." }, { status: 400 });
  }

  const category = await prisma.category.findUnique({ where: { id: categoryId } });
  if (!category) {
    return NextResponse.json({ error: "Categoría inexistente." }, { status: 404 });
  }

  const existing = await prisma.vote.findUnique({
    where: { userId_categoryId: { userId, categoryId } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Todavía no votaste en esta categoría." }, { status: 404 });
  }

  const isTextType = category.type === "TEXT" || category.type === "TEXT3";

  let fileUrl = existing.fileUrl ?? undefined;
  if (file && !isTextType) {
    if (isStickerCategory(category)) {
      if (file.size <= 0) {
        return NextResponse.json({ error: "El archivo está vacío." }, { status: 400 });
      }
      const valid = await validateStickerImageFile(file);
      if (!valid.ok) {
        return NextResponse.json({ error: valid.error }, { status: 400 });
      }
      const safeName = stickerFileName(file.name, valid.sniffed);
      const blob = await put(`votes/${userId}/${categoryId}-${Date.now()}-${safeName}`, file, {
        access: "public",
        contentType: valid.sniffed.mime,
      });
      fileUrl = blob.url;
    } else {
      const blob = await put(`votes/${userId}/${categoryId}-${file.name}`, file, { access: "public" });
      fileUrl = blob.url;
    }
  }

  if (category.type === "TEXT" && !textAnswer) {
    return NextResponse.json({ error: "Esta categoría requiere una respuesta de texto." }, { status: 400 });
  }
  if (category.type === "TEXT3" && (!textAnswer || !textAnswer2 || !textAnswer3)) {
    return NextResponse.json({ error: "Esta categoría requiere completar los 3 campos de texto." }, { status: 400 });
  }
  if (!isTextType && !fileUrl) {
    return NextResponse.json({ error: "Esta categoría requiere subir un archivo." }, { status: 400 });
  }

  const vote = await prisma.vote.update({
    where: { userId_categoryId: { userId, categoryId } },
    data: {
      textAnswer: textAnswer ?? undefined,
      textAnswer2: category.type === "TEXT3" ? textAnswer2 ?? undefined : undefined,
      textAnswer3: category.type === "TEXT3" ? textAnswer3 ?? undefined : undefined,
      fileUrl,
    },
  });

  return NextResponse.json(vote);
}
