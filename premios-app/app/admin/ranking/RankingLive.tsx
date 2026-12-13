"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "framer-motion";
import type { RankingUser } from "@/lib/ranking";

const medal: Record<number, { label: string; className: string; place: string }> = {
  1: { label: "1.º", className: "podio-gold", place: "Primer puesto" },
  2: { label: "2.º", className: "podio-silver", place: "Segundo puesto" },
  3: { label: "3.º", className: "podio-bronze", place: "Tercer puesto" },
};

function signature(data: RankingUser[]) {
  return JSON.stringify(data.map((u) => [u.id, u.points, u.rank, u.name, u.image]));
}

function formatTime(d: Date) {
  return d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function rankLabel(rank: number) {
  return medal[rank]?.label ?? `${rank}.º`;
}

function AnimatedPoints({ value, reduce }: { value: number; reduce: boolean }) {
  const [display, setDisplay] = useState(value);
  const prev = useRef(value);
  useEffect(() => {
    const from = prev.current;
    prev.current = value;
    if (reduce || from === value) {
      setDisplay(value);
      return;
    }
    const duration = Math.min(900, 350 + Math.abs(value - from) * 40);
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(from + (value - from) * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, reduce]);
  return <>{display}</>;
}

export default function RankingLive({ initialRanking }: { initialRanking: RankingUser[] }) {
  const [ranking, setRanking] = useState<RankingUser[]>(initialRanking);
  const [status, setStatus] = useState<"live" | "error">("live");
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [deltas, setDeltas] = useState<Record<string, number>>({});
  const [enteredPodium, setEnteredPodium] = useState<Record<string, number>>({});
  const reduce = useReducedMotion() ?? false;

  const rankingRef = useRef(ranking);
  const sigRef = useRef(signature(initialRanking));
  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);
  const prevPodiumIdsRef = useRef<Set<string>>(new Set(initialRanking.slice(0, 3).map((u) => u.id)));

  useEffect(() => {
    setLastUpdatedAt(new Date());
  }, []);

  useEffect(() => {
    rankingRef.current = ranking;
  }, [ranking]);

  useEffect(() => {
    mountedRef.current = true;
    const controller = new AbortController();

    const poll = async () => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      try {
        const res = await fetch("/api/ranking", { cache: "no-store", signal: controller.signal });
        if (!res.ok) throw new Error(`status ${res.status}`);
        const data = (await res.json()) as RankingUser[];
        if (!mountedRef.current) return;

        const nextSig = signature(data);
        if (nextSig !== sigRef.current) {
          const prev = rankingRef.current;
          const prevPoints = new Map(prev.map((u) => [u.id, u.points]));
          const newPodiumIds = new Set(data.slice(0, 3).map((u) => u.id));

          const nextDeltas: Record<string, number> = {};
          for (const u of data) {
            const before = prevPoints.get(u.id);
            if (before !== undefined && before !== u.points) nextDeltas[u.id] = u.points - before;
          }
          const nextEntered: Record<string, number> = {};
          for (const id of Array.from(newPodiumIds)) {
            if (!prevPodiumIdsRef.current.has(id)) nextEntered[id] = Date.now();
          }

          sigRef.current = nextSig;
          prevPodiumIdsRef.current = newPodiumIds;
          setRanking(data);

          if (Object.keys(nextDeltas).length > 0) {
            setDeltas(nextDeltas);
            window.setTimeout(() => {
              if (!mountedRef.current) return;
              setDeltas((cur) => {
                const copy = { ...cur };
                for (const k of Object.keys(nextDeltas)) if (copy[k] === nextDeltas[k]) delete copy[k];
                return copy;
              });
            }, 3500);
          }
          if (Object.keys(nextEntered).length > 0) {
            setEnteredPodium((cur) => ({ ...cur, ...nextEntered }));
            window.setTimeout(() => {
              if (!mountedRef.current) return;
              setEnteredPodium((cur) => {
                const copy = { ...cur };
                for (const k of Object.keys(nextEntered)) if (copy[k] === nextEntered[k]) delete copy[k];
                return copy;
              });
            }, 2200);
          }
        }

        setLastUpdatedAt(new Date());
        setStatus("live");
      } catch (err: any) {
        if (err?.name === "AbortError") return;
        if (mountedRef.current) setStatus("error");
      } finally {
        inFlightRef.current = false;
      }
    };

    const id = window.setInterval(poll, 3000);
    return () => {
      mountedRef.current = false;
      window.clearInterval(id);
      controller.abort();
    };
  }, []);

  const podiumUsers = ranking.slice(0, 3);
  const rest = ranking.slice(3);
  const slots: { podiumPlace: 1 | 2 | 3; user: RankingUser | null }[] = [
    { podiumPlace: 2, user: podiumUsers[1] ?? null },
    { podiumPlace: 1, user: podiumUsers[0] ?? null },
    { podiumPlace: 3, user: podiumUsers[2] ?? null },
  ];

  const spring = reduce ? { duration: 0 } : { type: "spring" as const, stiffness: 420, damping: 38, mass: 0.8 };

  const deltaBadge = (id: string) => {
    const d = deltas[id];
    if (!d) return null;
    const positive = d > 0;
    return (
      <span className={`points-delta ${positive ? "up" : "down"}`} aria-label={`Cambio de puntos: ${d > 0 ? "+" : ""}${d}`}>
        {positive ? "+" : ""}
        {d}
      </span>
    );
  };

  return (
    <div className="ranking-live">
      <div className="ranking-live-bar" aria-live="polite">
        <span className={`live-indicator ${status === "live" ? "is-live" : "is-error"}`}>
          <span className="live-dot" aria-hidden="true" />
          {status === "live" ? "EN VIVO" : "Reconectando..."}
        </span>
        <span className="live-updated">
          {lastUpdatedAt ? `Última actualización: ${formatTime(lastUpdatedAt)}` : "Actualizando..."}
        </span>
      </div>

      {ranking.length === 0 ? (
        <p className="respuestas-empty">Todavía no hay jugadores para mostrar.</p>
      ) : (
        <LayoutGroup>
          <section className="podio" aria-label="Podio">
            {slots.map(({ podiumPlace, user }) => {
              const m = medal[podiumPlace];
              return (
                <div key={podiumPlace} className={`podio-slot ${m.className}`}>
                  <AnimatePresence mode="popLayout" initial={false}>
                    {user ? (
                      <motion.div
                        key={user.id}
                        layoutId={reduce ? undefined : `player-${user.id}`}
                        layout={!reduce}
                        initial={reduce ? false : { opacity: 0, y: 18, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={reduce ? { opacity: 0 } : { opacity: 0, y: -12, scale: 0.96 }}
                        transition={spring}
                        className={`podio-col ${m.className} ${enteredPodium[user.id] ? "podio-entered" : ""}`}
                      >
                        <div className="podio-avatar-wrap">
                          {user.image ? (
                            <img src={user.image} alt={user.name} className="podio-avatar" />
                          ) : (
                            <span className="podio-avatar podio-avatar-placeholder">{user.name.charAt(0).toUpperCase()}</span>
                          )}
                          <span className="podio-badge">{rankLabel(user.rank)}</span>
                        </div>
                        <p className="podio-name" title={user.name}>{user.name}</p>
                        <p className="podio-points">
                          <AnimatedPoints value={user.points} reduce={reduce} /> pts
                          {deltaBadge(user.id)}
                        </p>
                        <div className="podio-block">
                          <span className="podio-block-rank">{rankLabel(user.rank)}</span>
                          <span className="podio-block-place">{m.place}</span>
                        </div>
                      </motion.div>
                    ) : (
                      <motion.div
                        key={`empty-${podiumPlace}`}
                        initial={false}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="podio-col podio-empty"
                      >
                        <div className="podio-avatar podio-avatar-placeholder">—</div>
                        <p className="podio-name muted">Sin jugador</p>
                        <div className="podio-block">
                          <span className="podio-block-rank">{m.label}</span>
                          <span className="podio-block-place">{m.place}</span>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </section>

          <section className="admin-card ranking-card">
            <h2 className="ranking-title">Resto de jugadores</h2>
            {rest.length === 0 ? (
              <p className="respuestas-empty">No hay más jugadores por fuera del podio.</p>
            ) : (
              <ol className="ranking-list ranking-list-full">
                <AnimatePresence initial={false}>
                  {rest.map((u) => (
                    <motion.li
                      key={u.id}
                      layoutId={reduce ? undefined : `player-${u.id}`}
                      layout={!reduce}
                      initial={reduce ? false : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduce ? { opacity: 0 } : { opacity: 0, y: -10 }}
                      transition={spring}
                    >
                      <span className="ranking-pos">#{u.rank}</span>
                      <span className="ranking-user">
                        {u.image ? (
                          <img src={u.image} alt={u.name} className="ranking-avatar" />
                        ) : (
                          <span className="ranking-avatar ranking-avatar-placeholder">{u.name.charAt(0).toUpperCase()}</span>
                        )}
                        <span className="ranking-name">{u.name}</span>
                      </span>
                      <span className="ranking-points">
                        <AnimatedPoints value={u.points} reduce={reduce} /> pts
                        {deltaBadge(u.id)}
                      </span>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ol>
            )}
          </section>
        </LayoutGroup>
      )}
    </div>
  );
}
