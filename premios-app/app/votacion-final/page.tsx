import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ensureFinalVoteSnapshot, getVotingConfig, getVotingStatus, isFinalOptionsPublished } from "@/lib/voting";
import BackLink from "../BackLink";
import VotingStatus from "../components/VotingStatus";
import FinalVoteCard from "./FinalVoteCard";

export const dynamic = "force-dynamic";

export default async function VotacionFinalPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user) redirect("/login");

  const config = await getVotingConfig();
  const status = getVotingStatus(config);
  const published = isFinalOptionsPublished(config);
  const open = status.finalOpen && published;
  const userId = (session.user as any).id;

  if (open) {
    await ensureFinalVoteSnapshot();
  }

  const [categories, finalVotes] = open
    ? await Promise.all([
        prisma.category.findMany({
          orderBy: { order: "asc" },
          include: {
            finalVoteOptions: {
              orderBy: { sortOrder: "asc" },
              select: { id: true, textValue: true, fileUrl: true },
            },
          },
        }),
        prisma.finalVote.findMany({
          where: { userId },
          select: { categoryId: true, selectedOptionId: true, selectedText: true },
        }),
      ])
    : [[], []];

  const finalMap = new Map(finalVotes.map((v) => [v.categoryId, v]));

  return (
    <main className="votar-page">
      <BackLink href="/" label="Inicio" />
      <header className="votar-header">
        <h1>Votación Final</h1>
        <p>Elegí tu opción favorita en cada categoría. Podés cambiar tu voto mientras la etapa esté habilitada.</p>
        <VotingStatus
          state={
            open
              ? "final-open"
              : status.finalClosed
                ? "final-closed"
                : "final-not-started"
          }
          className="voting-status-inline"
        />
        {status.finalOpen && !published && (
          <p className="vote-card-desc" style={{ marginTop: "0.75rem" }}>
            La votación final todavía no fue publicada por el administrador.
          </p>
        )}
      </header>

      {!open ? null : categories.length === 0 ? (
        <p>Todavía no hay categorías cargadas.</p>
      ) : (
        <div className="votar-grid">
          {categories.map((c) => {
            const textOptions =
              c.type === "TEXT" || c.type === "TEXT3"
                ? c.finalVoteOptions.map((o) => o.textValue).filter((v): v is string => Boolean(v))
                : [];

            const fileOptions =
              c.type === "PHOTO" || c.type === "AUDIO"
                ? c.finalVoteOptions
                    .filter((o) => o.fileUrl)
                    .map((o) => ({ id: o.id, fileUrl: o.fileUrl as string }))
                : [];

            return (
              <FinalVoteCard
                key={c.id}
                categoryId={c.id}
                name={c.name}
                description={c.description}
                type={c.type}
                textOptions={textOptions}
                fileOptions={fileOptions}
                existingVote={finalMap.get(c.id) ?? null}
              />
            );
          })}
        </div>
      )}
    </main>
  );
}
