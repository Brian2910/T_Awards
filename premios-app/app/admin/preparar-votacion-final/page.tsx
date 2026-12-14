import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions, isAdmin } from "@/lib/auth";
import BackLink from "../../BackLink";
import FinalPrepClient from "./FinalPrepClient";

export const dynamic = "force-dynamic";

export default async function PrepararVotacionFinalPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user) redirect("/login");
  if (!isAdmin(session.user.email)) redirect("/");

  return (
    <main className="votar-page">
      <BackLink href="/admin" label="Panel admin" />
      <header className="votar-header">
        <h1>Preparar votación final</h1>
        <p>Revisá las propuestas preliminares, agrupá variantes manualmente y definí las opciones definitivas antes de publicar.</p>
      </header>
      <FinalPrepClient />
    </main>
  );
}
