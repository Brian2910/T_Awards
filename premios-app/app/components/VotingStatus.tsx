import type { ReactNode } from "react";

export type VotingStatusVariant =
  | "preliminary-open"
  | "preliminary-closed"
  | "final-not-started"
  | "final-open"
  | "final-closed";

type Tone = "open" | "waiting" | "closed";

type StatusContent = {
  tone: Tone;
  icon: ReactNode;
  title: string;
  description: string;
};

function HeartCheckIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20.5s-7.5-4.6-7.5-10A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 7.5 3.5c0 5.4-7.5 10-7.5 10Z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
      <path d="M8 10.5V7.75A4 4 0 0 1 16 7.75v2.75" />
      <path d="M12 14.5v2.5" />
    </svg>
  );
}

function HourglassIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 3.5h10" />
      <path d="M7 20.5h10" />
      <path d="M8 3.5c0 4 4 5.5 4 8.5s-4 4.5-4 8.5" />
      <path d="M16 3.5c0 4-4 5.5-4 8.5s4 4.5 4 8.5" />
    </svg>
  );
}

function StarBallotIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.5" y="5.5" width="17" height="13" rx="3" />
      <path d="m12 9 1.1 2.2 2.4.35-1.75 1.7.42 2.4L12 14.5l-2.17 1.15.42-2.4-1.75-1.7 2.4-.35Z" />
    </svg>
  );
}

function FlagIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 21V4" />
      <path d="M6 4.5h9.5l-1.6 3.25L15.5 11H6" />
      <path d="M6 11h7l-1.4 2.8L12.9 16H6" />
    </svg>
  );
}

const CONTENT: Record<VotingStatusVariant, StatusContent> = {
  "preliminary-open": {
    tone: "open",
    icon: <HeartCheckIcon />,
    title: "Votación preliminar abierta",
    description:
      "Elegí a tus favoritos en cada categoría. Podés editar tus respuestas mientras la etapa siga abierta.",
  },
  "preliminary-closed": {
    tone: "waiting",
    icon: <LockIcon />,
    title: "La votación preliminar terminó",
    description:
      "Tus respuestas quedaron guardadas. La votación final todavía no comenzó.",
  },
  "final-not-started": {
    tone: "waiting",
    icon: <HourglassIcon />,
    title: "La votación final todavía no comenzó",
    description:
      "Se habilita automáticamente cuando cierra la votación preliminar. Mientras tanto, podés revisar tus respuestas.",
  },
  "final-open": {
    tone: "open",
    icon: <StarBallotIcon />,
    title: "Votación final abierta",
    description:
      "Elegí una opción por categoría. Podés cambiar tu voto mientras la final siga habilitada.",
  },
  "final-closed": {
    tone: "closed",
    icon: <FlagIcon />,
    title: "La votación final terminó",
    description:
      "Ya no se pueden emitir ni modificar votos. ¡Gracias por participar de los Trolas Awards!",
  },
};

interface Props {
  state: VotingStatusVariant;
  title?: string;
  description?: string;
  className?: string;
}

export default function VotingStatus({ state, title, description, className }: Props) {
  const content = CONTENT[state];

  return (
    <div
      className={`voting-status voting-status-${content.tone}${className ? ` ${className}` : ""}`}
      role="status"
    >
      <span className="voting-status-icon" aria-hidden="true">
        {content.icon}
      </span>
      <div className="voting-status-text">
        <p className="voting-status-title">{title ?? content.title}</p>
        <p className="voting-status-desc">{description ?? content.description}</p>
      </div>
    </div>
  );
}
