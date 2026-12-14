import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions, isAdmin } from "@/lib/auth";
import { ensureFinalVoteSnapshot, getVotingConfig, isFinalOptionsPublished, isFinalVotingOpen } from "@/lib/voting";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  if (!isAdmin(session.user.email)) return NextResponse.json({ error: "No autorizado." }, { status: 403 });

  const config = await getVotingConfig();
  const categories = await prisma.category.findMany({ select: { id: true } });
  const optionCounts = await prisma.finalVoteOption.groupBy({ by: ["categoryId"], _count: { _all: true } });
  const countMap = new Map(optionCounts.map((r) => [r.categoryId, r._count._all]));
  const categoriesWithOptions = categories.filter((c) => (countMap.get(c.id) ?? 0) > 0).length;

  return NextResponse.json({
    preliminaryEndsAt: config.preliminaryEndsAt,
    finalEndsAt: config.finalEndsAt,
    finalOptionsPublishedAt: config.finalOptionsPublishedAt,
    finalOpen: isFinalVotingOpen(config),
    totalCategories: categories.length,
    categoriesWithOptions,
    snapshotReady: categories.length > 0 && categoriesWithOptions === categories.length,
    published: isFinalOptionsPublished(config),
  });
}

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  if (!isAdmin(session.user.email)) return NextResponse.json({ error: "No autorizado." }, { status: 403 });

  const config = await getVotingConfig();
  if (isFinalOptionsPublished(config)) {
    return NextResponse.json({ error: "La votación final ya fue publicada. No se puede regenerar el snapshot automático." }, { status: 400 });
  }

  await ensureFinalVoteSnapshot();
  const updated = await getVotingConfig();
  const categories = await prisma.category.findMany({ select: { id: true } });
  const optionCounts = await prisma.finalVoteOption.groupBy({ by: ["categoryId"], _count: { _all: true } });
  const countMap = new Map(optionCounts.map((r) => [r.categoryId, r._count._all]));
  const categoriesWithOptions = categories.filter((c) => (countMap.get(c.id) ?? 0) > 0).length;

  return NextResponse.json({
    ok: true,
    preliminaryEndsAt: updated.preliminaryEndsAt,
    finalEndsAt: updated.finalEndsAt,
    finalOptionsPublishedAt: updated.finalOptionsPublishedAt,
    finalOpen: isFinalVotingOpen(updated),
    totalCategories: categories.length,
    categoriesWithOptions,
    snapshotReady: categories.length > 0 && categoriesWithOptions === categories.length,
    published: isFinalOptionsPublished(updated),
  });
}
