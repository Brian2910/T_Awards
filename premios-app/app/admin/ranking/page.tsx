import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions, isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import BackLink from "../../BackLink";
import RankingLive from "./RankingLive";
import { withCompetitionRank } from "@/lib/ranking";

export default async function AdminRankingPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user) redirect("/login");
  if (!isAdmin(session.user.email)) redirect("/");

  const users = await prisma.user.findMany({
    select: { id: true, name: true, image: true, points: true },
  });
  const ranked = withCompetitionRank(users);

  return (
    <main className="votar-page">
      <BackLink href="/admin" label="Panel admin" />
      <header className="votar-header">
        <h1>Ranking de jugadores</h1>
        <p>Clasificación en vivo por puntos acumulados durante la ceremonia.</p>
      </header>

      <RankingLive initialRanking={ranked} />
    </main>
  );
}
