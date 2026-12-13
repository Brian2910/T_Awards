export type RankingUser = {
  id: string;
  name: string;
  image: string | null;
  points: number;
  rank: number; // competencia: 1 + cantidad de usuarios con más puntos
};

// Fuente de verdad de puntos: User.points (acumulado por POST /api/points con increment atómico en transacción).
// Orden determinista: puntos desc, nombre asc (es), id asc.
// Empates: ranking de competencia (1 + cantidad de usuarios con más puntos) => ej. 1,1,3.
export function withCompetitionRank<T extends { id: string; name: string; image: string | null; points: number }>(
  users: T[]
): RankingUser[] {
  const sorted = [...users].sort(
    (a, b) => b.points - a.points || a.name.localeCompare(b.name, "es") || a.id.localeCompare(b.id)
  );
  return sorted.map((u) => ({
    ...u,
    rank: sorted.filter((o) => o.points > u.points).length + 1,
  }));
}
