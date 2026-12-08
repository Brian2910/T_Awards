import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions, isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getVotingConfig, isFinalVotingOpen, isPreliminaryVotingOpen } from "@/lib/voting";

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!isAdmin(session?.user?.email)) {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  if (session?.user && (session.user as any).id === params.id) {
    return NextResponse.json(
      { error: "No podés eliminarte a vos mismo." },
      { status: 400 }
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: params.id },
    select: { id: true, _count: { select: { votes: true, finalVotes: true } } },
  });
  if (!user) {
    return NextResponse.json({ error: "Usuario inexistente." }, { status: 404 });
  }

  const hasVotes = user._count.votes > 0 || user._count.finalVotes > 0;
  if (hasVotes) {
    const config = await getVotingConfig();
    const preliminaryOpen = isPreliminaryVotingOpen(config);
    const finalOpen = isFinalVotingOpen(config);
    const stageMsg = preliminaryOpen
      ? "Hay una etapa de votación en curso."
      : finalOpen
      ? "La votación final está en curso."
      : "La cuenta tiene votos registrados.";

    return NextResponse.json(
      {
        error: `${stageMsg} No se puede eliminar un usuario con votos asociados para preservar la integridad de los resultados. Podés conservar la cuenta sin usarla.`,
      },
      { status: 409 }
    );
  }

  await prisma.user.delete({ where: { id: params.id } });

  return NextResponse.json({ deleted: true });
}