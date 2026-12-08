import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions, isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getVotingConfig } from "@/lib/voting";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  if (!isAdmin(session.user.email)) return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  const config = await getVotingConfig();
  return NextResponse.json(config);
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  if (!isAdmin(session.user.email)) return NextResponse.json({ error: "No autorizado." }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const preliminaryEndsAtRaw = body.preliminaryEndsAt;
  const finalEndsAtRaw = body.finalEndsAt;

  const preliminaryEndsAt = preliminaryEndsAtRaw ? new Date(preliminaryEndsAtRaw) : null;
  const finalEndsAt = finalEndsAtRaw ? new Date(finalEndsAtRaw) : null;

  if (preliminaryEndsAt && Number.isNaN(preliminaryEndsAt.getTime())) {
    return NextResponse.json({ error: "Fecha de cierre preliminar inválida." }, { status: 400 });
  }
  if (finalEndsAt && Number.isNaN(finalEndsAt.getTime())) {
    return NextResponse.json({ error: "Fecha de cierre final inválida." }, { status: 400 });
  }
  if (finalEndsAt && !preliminaryEndsAt) {
    return NextResponse.json({ error: "Definí primero el cierre de la votación preliminar." }, { status: 400 });
  }
  if (preliminaryEndsAt && finalEndsAt && finalEndsAt < preliminaryEndsAt) {
    return NextResponse.json({ error: "El cierre final no puede ser anterior al cierre preliminar." }, { status: 400 });
  }

  const config = await prisma.votingConfig.upsert({
    where: { id: "default" },
    update: { preliminaryEndsAt, finalEndsAt },
    create: { id: "default", preliminaryEndsAt, finalEndsAt },
  });

  return NextResponse.json(config);
}
