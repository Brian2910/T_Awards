import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions, isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getVotingConfig, getVotingStatus, isFinalOptionsPublished } from "@/lib/voting";

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  if (!isAdmin(session.user.email)) return NextResponse.json({ error: "No autorizado." }, { status: 403 });

  const config = await getVotingConfig();
  const status = getVotingStatus(config);
  if (!status.preliminaryClosed) {
    return NextResponse.json({ error: "La votación preliminar debe estar cerrada antes de publicar." }, { status: 400 });
  }
  if (isFinalOptionsPublished(config)) {
    return NextResponse.json({ error: "La votación final ya fue publicada." }, { status: 400 });
  }

  const categories = await prisma.category.findMany({
    orderBy: { order: "asc" },
    include: { finalVoteOptions: { select: { id: true, textValue: true, fileUrl: true } } },
  });
  if (categories.length === 0) {
    return NextResponse.json({ error: "No hay categorías para publicar." }, { status: 400 });
  }
  const missing = categories.filter((c) => c.finalVoteOptions.length === 0).map((c) => c.name);
  if (missing.length > 0) {
    return NextResponse.json({ error: `Hay categorías sin opciones preparadas: ${missing.join(", ")}` }, { status: 400 });
  }
  const invalid = categories.find((c) => {
    const isText = c.type === "TEXT" || c.type === "TEXT3";
    return c.finalVoteOptions.some((o) => (isText ? !o.textValue || o.fileUrl : !o.fileUrl || o.textValue));
  });
  if (invalid) {
    return NextResponse.json({ error: `La categoría "${invalid.name}" tiene opciones inválidas.` }, { status: 400 });
  }

  try {
    await prisma.$transaction(async (tx) => {
      const fresh = await tx.votingConfig.findUnique({ where: { id: "default" } });
      if (fresh?.finalOptionsPublishedAt) throw new Error("ALREADY_PUBLISHED");
      // No se modifican opciones ni votos; solo se marca la publicación de forma atómica.
      await tx.votingConfig.upsert({
        where: { id: "default" },
        update: { finalOptionsPublishedAt: new Date() },
        create: { id: "default", finalOptionsPublishedAt: new Date() },
      });
    });
  } catch (e: unknown) {
    if (e instanceof Error && e.message === "ALREADY_PUBLISHED") {
      return NextResponse.json({ error: "La votación final ya fue publicada." }, { status: 400 });
    }
    throw e;
  }

  return NextResponse.json({ ok: true });
}
