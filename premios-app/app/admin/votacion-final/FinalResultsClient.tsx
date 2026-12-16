"use client";

import { useState } from "react";
import type { FinalResultsCategory, FinalResultsOption, FinalResultsVote } from "@/lib/final-results";
import Avatar from "../../components/Avatar";
import { isStickerCategory } from "@/lib/media";

const TYPE_LABEL: Record<FinalResultsCategory["type"], string> = {
  TEXT: "Texto",
  TEXT3: "Texto (3 campos)",
  PHOTO: "Foto",
  AUDIO: "Audio",
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleString("es-AR", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

function optionLabel(category: FinalResultsCategory, option: FinalResultsOption) {
  if (option.textValue) return option.textValue;
  const index = category.options.findIndex((o) => o.id === option.id);
  return index >= 0 ? `Opción ${index + 1}` : "Opción";
}

function OptionMedia({ category, option }: { category: FinalResultsCategory; option: FinalResultsOption }) {
  if (category.type === "PHOTO" && option.fileUrl) {
    const sticker = isStickerCategory(category);
    return (
      <a href={option.fileUrl} target="_blank" rel="noreferrer" className="final-results-thumb-link">
        <img src={option.fileUrl} alt={optionLabel(category, option)} className="final-results-thumb" loading="lazy" decoding="async" style={{ objectFit: sticker ? "contain" : "cover", background: "rgba(0,0,0,0.12)" }} />
      </a>
    );
  }

  if (category.type === "AUDIO" && option.fileUrl) {
    return <audio controls preload="none" src={option.fileUrl} className="final-results-audio" />;
  }

  return null;
}

function VoteChoice({ category, vote }: { category: FinalResultsCategory; vote: FinalResultsVote }) {
  if (category.type === "PHOTO") {
    const sticker = isStickerCategory(category);
    return vote.choiceFileUrl ? (
      <a href={vote.choiceFileUrl} target="_blank" rel="noreferrer" className="final-results-choice-media">
        <img src={vote.choiceFileUrl} alt={vote.choiceLabel ?? "Foto elegida"} className="final-results-vote-photo" loading="lazy" decoding="async" style={{ objectFit: sticker ? "contain" : "cover", background: "rgba(0,0,0,0.12)" }} />
        <span>{vote.choiceLabel ?? "Ver foto"}</span>
      </a>
    ) : (
      <span className="final-results-choice-empty">Sin foto registrada</span>
    );
  }

  if (category.type === "AUDIO") {
    return vote.choiceFileUrl ? (
      <div className="final-results-choice-media final-results-choice-audio">
        <span>{vote.choiceLabel ?? "Audio elegido"}</span>
        <audio controls preload="none" src={vote.choiceFileUrl} className="final-results-audio" />
      </div>
    ) : (
      <span className="final-results-choice-empty">Sin audio registrado</span>
    );
  }

  return <span className="final-results-choice-text">{vote.choiceText ?? "Sin respuesta registrada"}</span>;
}

export default function FinalResultsClient({ categories }: { categories: FinalResultsCategory[] }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  function toggle(categoryId: string) {
    setExpanded((current) => ({ ...current, [categoryId]: !current[categoryId] }));
  }

  if (categories.length === 0) {
    return <p className="respuestas-empty">Todavía no hay categorías cargadas.</p>;
  }

  return (
    <div className="final-results-list">
      {categories.map((category) => {
        const isExpanded = Boolean(expanded[category.id]);
        const hasVotes = category.totalVotes > 0;

        return (
          <section key={category.id} className="admin-card final-results-card">
            <div className="final-results-header">
              <div className="final-results-heading">
                <span className="vote-card-type">{TYPE_LABEL[category.type]}</span>
                <h2>{category.name}</h2>
                {category.description && <p className="vote-card-desc">{category.description}</p>}
              </div>
              <span className={`final-vote-badge final-results-total ${hasVotes ? "is-active" : ""}`}>
                {category.totalVotes} {category.totalVotes === 1 ? "voto" : "votos"}
              </span>
            </div>

            <div className="final-results-options">
              {category.options.length === 0 ? (
                <p className="respuestas-empty">No hay opciones en el snapshot para esta categoría.</p>
              ) : (
                category.options.map((option) => (
                  <div key={option.id} className="final-results-option">
                    {(category.type === "PHOTO" || category.type === "AUDIO") && option.fileUrl && (
                      <div className="final-results-option-media">
                        <OptionMedia category={category} option={option} />
                      </div>
                    )}
                    <div className="final-results-option-info">
                      <div className="final-results-option-top">
                        <span className="final-results-option-label">{optionLabel(category, option)}</span>
                        <span className="final-results-option-count">
                          {option.votes} {option.votes === 1 ? "voto" : "votos"} · {option.percentage}%
                        </span>
                      </div>
                      <div
                        className="final-results-bar"
                        role="progressbar"
                        aria-valuenow={option.percentage}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`${optionLabel(category, option)}: ${option.percentage}%`}
                      >
                        <span style={{ width: `${option.percentage}%` }} />
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            <button
              type="button"
              className="final-results-toggle"
              onClick={() => toggle(category.id)}
              aria-expanded={isExpanded}
            >
              {isExpanded
                ? "Ocultar elecciones individuales"
                : `Ver elecciones individuales (${category.votes.length})`}
            </button>

            {isExpanded &&
              (hasVotes ? (
                <ul className="final-results-votes">
                  {category.votes.map((vote) => (
                    <li key={vote.id} className="final-results-vote">
                      <Avatar src={vote.user.image} name={vote.user.name} className="final-results-avatar" />
                      <div className="final-results-vote-main">
                        <div className="final-results-vote-top">
                          <strong>{vote.user.name}</strong>
                          <span className="final-results-vote-date">{formatDate(vote.createdAt)}</span>
                        </div>
                        <div className="final-results-vote-choice">
                          <VoteChoice category={category} vote={vote} />
                        </div>
                        <span className="final-results-vote-meta">
                          {vote.optionVotes} {vote.optionVotes === 1 ? "voto" : "votos"} en esa opción
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="respuestas-empty">Todavía nadie emitió un voto final en esta categoría.</p>
              ))}
          </section>
        );
      })}
    </div>
  );
}
