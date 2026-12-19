"use client";

import { useEffect, useState } from "react";
import { isStickerCategory } from "@/lib/media";

type CategoryType = "TEXT" | "TEXT3" | "PHOTO" | "AUDIO";

type FileOption = { id: string; fileUrl: string };
type ExistingVote = { selectedOptionId: string | null; selectedText: string | null } | null;

interface Props {
  categoryId: string;
  name: string;
  description: string | null;
  type: CategoryType;
  textOptions: string[];
  fileOptions: FileOption[];
  existingVote: ExistingVote;
}

export default function FinalVoteCard({
  categoryId,
  name,
  description,
  type,
  textOptions,
  fileOptions,
  existingVote,
}: Props) {
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(existingVote?.selectedOptionId ?? null);
  const [selectedText, setSelectedText] = useState<string | null>(existingVote?.selectedText ?? null);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState<{ url: string; alt: string } | null>(null);

  const hasVote = Boolean(selectedOptionId || selectedText);
  const isSticker = type === "PHOTO" && isStickerCategory({ name });

  useEffect(() => {
    if (!zoomed) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setZoomed(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [zoomed]);


  async function saveVote(payload: { selectedOptionId?: string | null; selectedText?: string | null }) {
    const prev = { selectedOptionId, selectedText };
    if (payload.selectedText !== undefined) {
      setSelectedText(payload.selectedText ?? null);
      setSelectedOptionId(null);
    }
    if (payload.selectedOptionId !== undefined) {
      setSelectedOptionId(payload.selectedOptionId ?? null);
      setSelectedText(null);
    }
    setStatus("saving");
    setError(null);
    const res = await fetch("/api/final-votes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ categoryId, ...payload }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setSelectedOptionId(prev.selectedOptionId);
      setSelectedText(prev.selectedText);
      setError(data.error ?? "No se pudo guardar el voto.");
      setStatus("error");
      return;
    }
    const saved = await res.json();
    setSelectedOptionId(saved.selectedOptionId ?? null);
    setSelectedText(saved.selectedText ?? null);
    setStatus("saved");
    setTimeout(() => setStatus("idle"), 1200);
  }

  function selectText(option: string) {
    void saveVote({ selectedText: option, selectedOptionId: null });
  }

  function selectFile(optionId: string) {
    void saveVote({ selectedOptionId: optionId, selectedText: null });
  }

  function unselectFile() {
    setSelectedOptionId(null);
    setSelectedText(null);
    setStatus("idle");
    setError(null);
  }


  return (
    <div className={`vote-card final-vote-card ${hasVote ? "final-vote-card-done" : ""}`}>
      <div className="vote-card-header" style={{ cursor: "default" }}>
        <div className="vote-card-header-text">
          <h2>{name}</h2>
          {description && <p className="vote-card-desc">{description}</p>}
        </div>
        <span className="final-vote-badge">{hasVote ? "Votada" : "Pendiente"}</span>
      </div>

      <div className="vote-card-body">
        {(type === "TEXT" || type === "TEXT3") && (
          <div className="final-text-options">
            {textOptions.length === 0 ? (
              <p className="respuestas-empty">No hay opciones disponibles.</p>
            ) : (
              textOptions.map((opt) => {
                const selected = selectedText === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    className={`final-text-option ${selected ? "final-option-selected" : ""}`}
                    onClick={() => selectText(opt)}
                    disabled={status === "saving"}
                  >
                    <span className="final-option-label">{opt}</span>
                    {selected && <span className="final-option-check">✓</span>}
                  </button>
                );
              })
            )}
          </div>
        )}

        {type === "PHOTO" && (
          <div className="final-photo-grid">
            {fileOptions.length === 0 ? (
              <p className="respuestas-empty">No hay imágenes disponibles.</p>
            ) : (
              fileOptions.map((opt, idx) => {
                const selected = selectedOptionId === opt.id;
                const alt = `Opción ${idx + 1} de ${name}`;
                return (
                  <div
                    key={opt.id}
                    className={`final-photo-option ${selected ? "final-option-selected" : ""} ${isSticker ? "final-photo-option-sticker" : ""}`}
                  >
                    <button
                      type="button"
                      className="final-photo-zoom"
                      onClick={(event) => {
                        event.stopPropagation();
                        setZoomed({ url: opt.fileUrl, alt });
                      }}
                      aria-label={`Ampliar ${alt}`}
                    >
                      <img src={opt.fileUrl} alt={alt} className="final-photo-img" loading="lazy" decoding="async" style={{ objectFit: isSticker ? "contain" : "cover", background: "rgba(0,0,0,0.12)" }} />
                    </button>
                    <label
                      className="final-photo-checkbox"
                      onClick={(event) => event.stopPropagation()}
                      aria-label={`Seleccionar ${alt}`}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => (selected ? unselectFile() : selectFile(opt.id))}
                        disabled={status === "saving"}
                        aria-label={`Seleccionar ${alt}`}
                      />
                    </label>
                  </div>
                );
              })
            )}
          </div>
        )}


        {type === "AUDIO" && (
          <div className="final-audio-list">
            {fileOptions.length === 0 ? (
              <p className="respuestas-empty">No hay audios disponibles.</p>
            ) : (
              fileOptions.map((opt, idx) => {
                const selected = selectedOptionId === opt.id;
                return (
                  <div key={opt.id} className={`final-audio-option ${selected ? "final-option-selected" : ""}`}>
                    <div className="final-audio-top">
                      <span className="final-audio-label">Opción {idx + 1}</span>
                      {selected && <span className="final-option-check">✓</span>}
                    </div>
                    <audio controls preload="none" src={opt.fileUrl} className="final-audio-player" />
                    <button
                      type="button"
                      className="final-select-btn"
                      onClick={() => selectFile(opt.id)}
                      disabled={status === "saving"}
                    >
                      {selected ? "Seleccionada" : "Elegir esta opción"}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}

        <div className="final-vote-status">
          {status === "saving" && <span className="vote-card-desc">Guardando...</span>}
          {status === "saved" && <span className="profile-message">Voto guardado.</span>}
          {status === "error" && <span className="vote-card-error">{error}</span>}
        </div>
      </div>

      {zoomed && (
        <div
          className="final-image-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Imagen ampliada"
          onClick={() => setZoomed(null)}
        >
          <button
            type="button"
            className="final-image-lightbox-close"
            aria-label="Cerrar imagen ampliada"
            onClick={(event) => {
              event.stopPropagation();
              setZoomed(null);
            }}
          >
            ×
          </button>
          <img
            src={zoomed.url}
            alt={zoomed.alt}
            className="final-image-lightbox-img"
            onClick={(event) => event.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}

