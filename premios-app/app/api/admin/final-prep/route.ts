import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions, isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ensureFinalVoteSnapshot, getVotingConfig, getVotingStatus, isFinalOptionsPublished } from "@/lib/voting";

type DraftOptionInput = {
  textValue?: string | null;
  fileUrl?: string | null;
  sourceVoteId?: string | null;
  proposalCount?: number;
  isManual?: boolean;
};

function normText(v: string) {
  return v.trim().replace(/\s+/g, " ");
}

function textKey(v: string) {
  return normText(v).toLocaleLowerCase("es");
}

function buildTextProposals(votes: { textAnswer: string | null; textAnswer2: string | null; textAnswer3: string | null }[], isText3: boolean) {
  const map = new Map<string, { key: string; textValue: string; count: number }>();
  for (const v of votes) {
    const vals = isText3 ? [v.textAnswer, v.textAnswer2, v.textAnswer3] : [v.textAnswer];
    const seen = new Set<string>();
    for (const raw of vals) {
      const t = normText(raw ?? "");
      if (!t) continue;
      const k = textKey(t);
      if (seen.has(k)) continue;
      seen.add(k);
      const prev = map.get(k);
      if (prev) prev.count += 1;
      else map.set(k, { key: k, textValue: t, count: 1 });
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.key.localeCompare(b.key, "es") || a.textValue.localeCompare(b.textValue, "es"));
}

function buildFileProposals(votes: { id: string; fileUrl: string | null }[]) {
  const map = new Map<string, { key: string; fileUrl: string; sourceVoteId: string; count: number }>();
  for (const v of votes) {
    const fileUrl = (v.fileUrl ?? "").trim();
    if (!fileUrl) continue;
    const prev = map.get(fileUrl);
    if (prev) prev.count += 1;
    else map.set(fileUrl, { key: fileUrl, fileUrl, sourceVoteId: v.id, count: 1 });
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.key.localeCompare(b.key, "es"));
}

async function getPayload() {
  const config = await getVotingConfig();
  const status = getVotingStatus(config);
  const categories = await prisma.category.findMany({
    orderBy: { order: "asc" },
    include: {
      votes: {
        select: { id: true, textAnswer: true, textAnswer2: true, textAnswer3: true, fileUrl: true, createdAt: true },
        orderBy: { createdAt: "asc" },
      },
      finalVoteOptions: {
        orderBy: { sortOrder: "asc" },
        select: { id: true, textValue: true, fileUrl: true, sortOrder: true, proposalCount: true, isManual: true, sourceVoteId: true },
      },
      _count: { select: { finalVotes: true } },
    },
  });

  return {
    preliminaryClosed: status.preliminaryClosed,
    finalOptionsPublishedAt: config.finalOptionsPublishedAt,
    published: isFinalOptionsPublished(config),
    categories: categories.map((c) => {
      const isText = c.type === "TEXT" || c.type === "TEXT3";
      return {
        id: c.id,
        name: c.name,
        description: c.description,
        type: c.type,
        totalVotes: c.votes.length,
        finalVotesCount: c._count.finalVotes,
        options: c.finalVoteOptions,
        proposals: isText
          ? buildTextProposals(c.votes, c.type === "TEXT3")
          : buildFileProposals(c.votes),
      };
    }),
  };
}

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  if (!isAdmin(session.user.email)) return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  return NextResponse.json(await getPayload());
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  if (!isAdmin(session.user.email)) return NextResponse.json({ error: "No autorizado." }, { status: 403 });

  const config = await getVotingConfig();
  const status = getVotingStatus(config);
  if (!status.preliminaryClosed) {
    return NextResponse.json({ error: "La votación preliminar debe estar cerrada para preparar la votación final." }, { status: 400 });
  }
  if (isFinalOptionsPublished(config)) {
    return NextResponse.json({ error: "La votación final ya fue publicada. No se pueden modificar las opciones." }, { status: 400 });
  }

  const body = await req.json().catch(() => ({}));
  const categoryId = typeof body.categoryId === "string" ? body.categoryId : "";
  const optionsInput: DraftOptionInput[] = Array.isArray(body.options) ? body.options : [];

  const category = await prisma.category.findUnique({
    where: { id: categoryId },
    include: { _count: { select: { finalVotes: true } } },
  });
  if (!category) return NextResponse.json({ error: "Categoría inexistente." }, { status: 404 });
  if (category._count.finalVotes > 0) {
    return NextResponse.json({ error: "No se pueden modificar opciones porque ya existen votos finales en esta categoría." }, { status: 400 });
  }

  const isText = category.type === "TEXT" || category.type === "TEXT3";
  const cleaned = optionsInput.map((o, i) => {
    const textValue = typeof o.textValue === "string" ? normText(o.textValue) : null;
    const fileUrl = typeof o.fileUrl === "string" ? o.fileUrl.trim() : null;
    const sourceVoteId = typeof o.sourceVoteId === "string" ? o.sourceVoteId : null;
    const proposalCount = Number.isFinite(o.proposalCount) ? Math.max(0, Math.floor(Number(o.proposalCount))) : 0;
    const isManual = Boolean(o.isManual);
    return { textValue, fileUrl, sourceVoteId, proposalCount, isManual, sortOrder: i };
  });

  for (const o of cleaned) {
    if (isText) {
      if (!o.textValue || o.fileUrl) return NextResponse.json({ error: "Cada opción de texto debe tener nombre y no debe incluir archivo." }, { status: 400 });
    } else {
      if (!o.fileUrl || o.textValue) return NextResponse.json({ error: "Cada opción de imagen/audio debe tener un archivo válido." }, { status: 400 });
    }
  }

  const seen = new Set<string>();
  for (const o of cleaned) {
    const k = isText ? `t:${textKey(o.textValue || "")}` : `f:${o.fileUrl}`;
    if (seen.has(k)) return NextResponse.json({ error: "Hay opciones duplicadas en esta categoría." }, { status: 400 });
    seen.add(k);
  }

  if (!isText) {
    const urls = cleaned.map((o) => o.fileUrl!).filter(Boolean);
    if (urls.length > 0) {
      const count = await prisma.vote.count({ where: { categoryId, fileUrl: { in: urls } } });
      // allow only urls that exist in preliminary proposals? they come from proposals; count can be >= urls unique but not a strict proof.
      // Instead validate individually by checking all urls are present.
      const found = await prisma.vote.findMany({ where: { categoryId, fileUrl: { in: urls } }, select: { fileUrl: true } });
      const foundSet = new Set(found.map((v) => v.fileUrl));
      const missing = urls.find((u) => !foundSet.has(u));
      if (missing) return NextResponse.json({ error: "Una de las opciones seleccionadas no pertenece a las propuestas preliminares de esta categoría." }, { status: 400 });
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.finalVoteOption.deleteMany({ where: { categoryId } });
    if (cleaned.length > 0) {
      await tx.finalVoteOption.createMany({
        data: cleaned.map((o) => ({
          categoryId,
          textValue: isText ? o.textValue : null,
          fileUrl: isText ? null : o.fileUrl,
          sourceVoteId: isText ? null : o.sourceVoteId,
          sortOrder: o.sortOrder,
          proposalCount: o.proposalCount,
          isManual: o.isManual,
        })),
      });
    }
  });

  return NextResponse.json({ ok: true });
}
