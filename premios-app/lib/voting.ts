import { prisma } from "./prisma";

export type VotingConfigShape = {
  id: string;
  preliminaryEndsAt: Date | null;
  finalEndsAt: Date | null;
  updatedAt: Date;
};

export async function getVotingConfig(): Promise<VotingConfigShape> {
  try {
    const config = await prisma.votingConfig.findUnique({ where: { id: "default" } });
    return (
      config ?? { id: "default", preliminaryEndsAt: null, finalEndsAt: null, updatedAt: new Date(0) }
    );
  } catch {
    // Si la tabla aún no existe (migración pendiente), no romper la app.
    return { id: "default", preliminaryEndsAt: null, finalEndsAt: null, updatedAt: new Date(0) };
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

// Deriva el estado de ambas etapas a partir de las fechas de VotingConfig.
//
// Lógica existente (se respeta):
// - Sin cierre preliminar configurado, la preliminar está abierta.
// - La final comienza exactamente cuando cierra la preliminar.
// - Sin cierre final configurado, la final queda abierta hasta que se configure.
// - El cierre final es inclusivo en el instante exacto; luego pasa a "cerrada".
export function getVotingStatus(
  config: { preliminaryEndsAt: Date | null; finalEndsAt: Date | null },
  now = new Date()
): VotingStatus {
  const { preliminaryEndsAt, finalEndsAt } = config;

  const preliminaryOpen = !preliminaryEndsAt || now < preliminaryEndsAt;
  const preliminaryClosed = !preliminaryOpen;

  // La final arranca al cerrarse la preliminar. Distinguimos "terminada"
  // de "todavía no comenzada" para no mostrar el mensaje equivocado.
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
    // Preliminar cerrada y final todavía no iniciada.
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
    // Dedupe dentro del mismo usuario para no inflar artificialmente (relevante en TEXT3).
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
    const key = fileUrl; // el recurso/URL identifica la propuesta
    const prev = map.get(key);
    if (prev) prev.count += 1;
    else map.set(key, { key, fileUrl, sourceVoteId: item.sourceVoteId, count: 1 });
  }
  return [...map.values()]
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key, "es"))
    .slice(0, limit);
}

// Genera la instantánea de opciones finales UNA sola vez por categoría.
// Una vez creada, no se recalcula (las respuestas preliminares quedan congeladas al iniciar la final).
// Criterio: se cuentan propuestas (TEXT3: se deduplica por usuario para no inflar). Se eligen las 3 más propuestas.
// Empate determinista: mayor cantidad, luego orden alfabético normalizado (es).
export async function ensureFinalVoteSnapshot() {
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
        data: ranked.map((r, i) => ({ categoryId: category.id, textValue: r.textValue, sortOrder: i })),
        skipDuplicates: true,
      });
      continue;
    }

    if (category.type === "TEXT3") {
      const ranked = rankTopText(category.votes.map((v) => [v.textAnswer ?? "", v.textAnswer2 ?? "", v.textAnswer3 ?? ""]));
      if (ranked.length === 0) continue;
      await prisma.finalVoteOption.createMany({
        data: ranked.map((r, i) => ({ categoryId: category.id, textValue: r.textValue, sortOrder: i })),
        skipDuplicates: true,
      });
      continue;
    }

    // PHOTO / AUDIO: agrupa por recurso (fileUrl) y toma las 3 más propuestas.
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
      })),
      skipDuplicates: true,
    });
  }
}
