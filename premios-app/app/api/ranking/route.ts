import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions, isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { withCompetitionRank } from "@/lib/ranking";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }
  if (!isAdmin(session.user.email)) {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  // Fuente de verdad: puntos acumulados en User.points (mantenidos por transacciones).
  const users = await prisma.user.findMany({
    select: { id: true, name: true, image: true, points: true },
  });

  return NextResponse.json(withCompetitionRank(users), {
    headers: { "Cache-Control": "no-store" },
  });
}
