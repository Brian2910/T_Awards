import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions, isAdmin } from "@/lib/auth";
import { getFinalResults } from "@/lib/final-results";
import BackLink from "../../BackLink";
import FinalResultsClient from "./FinalResultsClient";

export const dynamic = "force-dynamic";

export default async function AdminFinalResultsPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    redirect("/login");
  }
  if (!isAdmin(session.user.email)) {
    redirect("/");
  }

  const categories = await getFinalResults();
  const totalVotes = categories.reduce((sum, category) => sum + category.totalVotes, 0);

  return (
    <main className="votar-page">
      <BackLink href="/admin" label="Panel admin" />
      <header className="votar-header">
        <h1>Resultados de votación final</h1>
        <p>
          Elecciones finales registradas por categoría. Los resultados se calculan a partir de los votos
          finales almacenados y de las opciones del snapshot.
        </p>
                <div className="admin-results-nav">
          <span className="final-vote-badge">
            {categories.length} {categories.length === 1 ? "categoría" : "categorías"}
          </span>
          <span className="final-vote-badge">
            {totalVotes} {totalVotes === 1 ? "voto final" : "votos finales"}
          </span>
          <a href="/admin/preparar-votacion-final" className="admin-section-link">
            Preparar votación final →
          </a>
          <a href="/admin/respuestas" className="admin-section-link">
            Ver respuestas preliminares →
          </a>
        </div>
      </header>

      <FinalResultsClient categories={categories} />
    </main>
  );
}

