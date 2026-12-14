import { prisma } from "./prisma";

export type VotingConfigShape = {
  id: string;
  preliminaryEndsAt: Date | null;
  finalEndsAt: Date | null;
  finalOptionsPublishedAt: Date | null;
  updatedAt: Date;
};

export async function getVotingConfig(): Promise<VotingConfigShape> {
  try {
    const config = await prisma.votingConfig.findUnique({ where: { id: "default" } });
    return (
      config ?? { id: "default", preliminaryEndsAt: null, finalEndsAt: null, finalOptionsPublishedAt: null, updatedAt: new Date(0) }
    );
  } catch {
    // Si la tabla aún no existe (migración pendiente), no romper la app.
    return { id: "default", preliminaryEndsAt: null, finalEndsAt: null, finalOptionsPublishedAt: null, updatedAt: new Date(0) };
  }
}

export type PreliminaryVotingState = "open" | "closed";
export type FinalVotingState = "not-started" | "open" | "closed";

export type VotingStage =
  | "preliminary-open"
  | "preliminary-closed"
  | "final-open"
  | "final-closed";

export interface VotingStatus {
  stage: VotingStage;
  preliminaryState: PreliminaryVotingState;
  finalState: FinalVotingState;
  preliminaryOpen: boolean;
  preliminaryClosed: boolean;
  finalOpen: boolean;
  finalClosed: boolean;
}

export function getVotingStatus(
  config: { preliminaryEndsAt: Date | null; finalEndsAt: Date | null },
  now = new Date()
): VotingStatus {
  const { preliminaryEndsAt, finalEndsAt } = config;

  const preliminaryOpen = !preliminaryEndsAt || now < preliminaryEndsAt;
  const preliminaryClosed = !preliminaryOpen;

  const finalStarted = preliminaryEndsAt != null && now >= preliminaryEndsAt;
  const finalClosed = finalStarted && finalEndsAt != null && now > finalEndsAt;
  const finalOpen = finalStarted && !finalClosed;

  const finalState: FinalVotingState = finalClosed ? "closed" : finalOpen ? "open" : "not-started";

  let stage: VotingStage;
  if (preliminaryOpen) {
    stage = "preliminary-open";
  } else if (finalClosed) {
    stage = "final-closed";
  } else if (finalOpen) {
    stage = "final-open";
  } else {
    stage = "preliminary-closed";
  }

  return {
    stage,
    preliminaryState: preliminaryOpen ? "open" : "closed",
    finalState,
    preliminaryOpen,
    preliminaryClosed,
    finalOpen,
    finalClosed,
  };
}

export function isFinalVotingOpen(
  config: { preliminaryEndsAt: Date | null; finalEndsAt: Date | null },
  now = new Date()
) {
  return getVotingStatus(config, now).finalOpen;
}

export function isPreliminaryVotingOpen(
  config: { preliminaryEndsAt: Date | null; finalEndsAt: Date | null },
  now = new Date()
) {
  return getVotingStatus(config, now).preliminaryOpen;
}

function normalizeText(value: string) {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase("es");
}

function displayText(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

type RankedText = { key: string; textValue: string; count: number };
type RankedFile = { key: string; fileUrl: string; sourceVoteId: string; count: number };

function rankTopText(valuesByUser: string[][], limit = 3): RankedText[] {
  const map = new Map<string, RankedText>();
  for (const userValues of valuesByUser) {
    const seenUser = new Set<string>();
    for (const raw of userValues) {
      const shown = displayText(raw ?? "");
      if (!shown) continue;
      const key = normalizeText(shown);
      if (seenUser.has(key)) continue;
      seenUser.add(key);
      const prev = map.get(key);
      if (prev) prev.count += 1;
      else map.set(key, { key, textValue: shown, count: 1 });
    }
  }
  return [...map.values()]
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key, "es") || a.textValue.localeCompare(b.textValue, "es"))
    .slice(0, limit);
}

function rankTopFiles(filesByUser: { fileUrl: string; sourceVoteId: string }[], limit = 3): RankedFile[] {
  const map = new Map<string, RankedFile>();
  for (const item of filesByUser) {
    const fileUrl = (item.fileUrl ?? "").trim();
    if (!fileUrl) continue;
    const key = fileUrl;
    const prev = map.get(key);
    if (prev) prev.count += 1;
    else map.set(key, { key, fileUrl, sourceVoteId: item.sourceVoteId, count: 1 });
  }
  return [...map.values()]
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key, "es"))
    .slice(0, limit);
}

export function isFinalOptionsPublished(config: { finalOptionsPublishedAt: Date | null }) {
  return config.finalOptionsPublishedAt != null;
}

export async function ensureFinalVoteSnapshot() {
  const config = await getVotingConfig();
  if (isFinalOptionsPublished(config)) return;

  const categories = await prisma.category.findMany({
    orderBy: { order: "asc" },
    include: {
      votes: {
        select: { id: true, textAnswer: true, textAnswer2: true, textAnswer3: true, fileUrl: true, createdAt: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  for (const category of categories) {
    const existingCount = await prisma.finalVoteOption.count({ where: { categoryId: category.id } });
    if (existingCount > 0) continue;

    if (category.type === "TEXT") {
      const ranked = rankTopText(category.votes.map((v) => [v.textAnswer ?? ""]));
      if (ranked.length === 0) continue;
      await prisma.finalVoteOption.createMany({
        data: ranked.map((r, i) => ({ categoryId: category.id, textValue: r.textValue, sortOrder: i, proposalCount: r.count, isManual: false })),
        skipDuplicates: true,
      });
      continue;
    }

    if (category.type === "TEXT3") {
      const ranked = rankTopText(category.votes.map((v) => [v.textAnswer ?? "", v.textAnswer2 ?? "", v.textAnswer3 ?? ""]));
      if (ranked.length === 0) continue;
      await prisma.finalVoteOption.createMany({
        data: ranked.map((r, i) => ({ categoryId: category.id, textValue: r.textValue, sortOrder: i, proposalCount: r.count, isManual: false })),
        skipDuplicates: true,
      });
      continue;
    }

    const ranked = rankTopFiles(
      category.votes.filter((v) => v.fileUrl).map((v) => ({ fileUrl: v.fileUrl as string, sourceVoteId: v.id }))
    );
    if (ranked.length === 0) continue;
    await prisma.finalVoteOption.createMany({
      data: ranked.map((r, i) => ({
        categoryId: category.id,
        sourceVoteId: r.sourceVoteId,
        fileUrl: r.fileUrl,
        sortOrder: i,
        proposalCount: r.count,
        isManual: false,
      })),
      skipDuplicates: true,
    });
  }
}
