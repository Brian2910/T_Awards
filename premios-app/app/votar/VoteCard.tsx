"use client";

import { useEffect, useRef, useState } from "react";
import { isStickerCategory } from "@/lib/media";

type CategoryType = "TEXT" | "TEXT3" | "PHOTO" | "AUDIO";

interface ExistingVote {
  textAnswer: string | null;
  textAnswer2: string | null;
  textAnswer3: string | null;
  fileUrl: string | null;
}

interface Props {
  categoryId: string;
  name: string;
  description: string | null;
  type: CategoryType;
  existingVote: ExistingVote | null;
  readOnly?: boolean;
}

export default function VoteCard({ categoryId, name, description, type, existingVote, readOnly = false }: Props) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [hasVote, setHasVote] = useState(Boolean(existingVote));
  const [currentFileUrl, setCurrentFileUrl] = useState(existingVote?.fileUrl ?? null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    audioRef.current = new Audio("/sounds/The-Category-is-Dance-or-Die.mp3");
  }, []);

  const [textAnswer, setTextAnswer] = useState(existingVote?.textAnswer ?? "");
  const [textAnswer2, setTextAnswer2] = useState(existingVote?.textAnswer2 ?? "");
  const [textAnswer3, setTextAnswer3] = useState(existingVote?.textAnswer3 ?? "");
  const [file, setFile] = useState<File | null>(null);

  const [status, setStatus] = useState<"idle" | "sending" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  const isFileType = type === "PHOTO" || type === "AUDIO";
  const isSticker = type === "PHOTO" && isStickerCategory({ name });
  // Para "Mejor sticker" no se usa `accept`: en Windows puede ocultar .webp/.gif.
  // La validación real del tipo se hace en backend por contenido (bytes).
  const fileAccept = type === "AUDIO" ? "audio/*" : isSticker ? undefined : "image/*";
  const showForm = !readOnly && (editing || (!hasVote && open));
  const showReadOnly = readOnly && open && hasVote;

  function startEditing() {
    if (readOnly) return;
    setTextAnswer(existingVote?.textAnswer ?? "");
    setTextAnswer2(existingVote?.textAnswer2 ?? "");
    setTextAnswer3(existingVote?.textAnswer3 ?? "");
    setFile(null);
    setEditing(true);
  }

  function cancelEditing() {
    setEditing(false);
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (readOnly) return;
    if (!editing) {
      audioRef.current?.play().catch((err) => console.error("Error reproduciendo audio:", err));
    }

    setError(null);
    setStatus("sending");

    const formData = new FormData();
    formData.append("categoryId", categoryId);
    if (type === "TEXT") {
      formData.append("textAnswer", textAnswer);
    } else if (type === "TEXT3") {
      formData.append("textAnswer", textAnswer);
      formData.append("textAnswer2", textAnswer2);
      formData.append("textAnswer3", textAnswer3);
    } else if (file) {
      formData.append("file", file);
    }

    const res = await fetch("/api/votes", {
      method: hasVote ? "PUT" : "POST",
      body: formData,
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "No se pudo guardar. Intentá de nuevo.");
      setStatus("error");
      return;
    }

    const saved = await res.json();
    setCurrentFileUrl(saved.fileUrl ?? currentFileUrl);
    setStatus("idle");
    setHasVote(true);
    setEditing(false);
    setOpen(false);
  }

  return (
    <div className="vote-card">
      <button
        type="button"
        className="vote-card-header"
        onClick={() => (readOnly ? (hasVote ? setOpen(!open) : undefined) : (!hasVote && setOpen(!open)))}
        disabled={readOnly ? !hasVote : hasVote}
      >
        <div className="vote-card-header-text">
          <h2>{name}</h2>
        </div>
        {hasVote ? (
          <span className="vote-card-check">✓</span>
        ) : (
          <span className={`vote-card-chevron ${open ? "vote-card-chevron-open" : ""}`}>
            ▾
          </span>
        )}
      </button>

      {hasVote && !editing && !readOnly && (
        <div className="vote-card-done-row">
          <button type="button" className="vote-card-edit-link" onClick={startEditing}>
            Editar respuesta
          </button>
        </div>
      )}

      {hasVote && readOnly && (
        <div className="vote-card-done-row">
          <button type="button" className="vote-card-edit-link" onClick={() => setOpen(!open)}>
            {open ? "Ocultar mi respuesta" : "Ver mi respuesta"}
          </button>
        </div>
      )}

      {showReadOnly && (
        <div className="vote-card-body">
          {description && <p className="vote-card-desc">{description}</p>}
          {type === "TEXT" && <p className="vote-card-desc" style={{ whiteSpace: "pre-wrap" }}>{existingVote?.textAnswer}</p>}
          {type === "TEXT3" && (
            <ul className="respuestas-multi">
              <li>{existingVote?.textAnswer}</li>
              <li>{existingVote?.textAnswer2}</li>
              <li>{existingVote?.textAnswer3}</li>
            </ul>
          )}
          {isFileType && currentFileUrl && (
            type === "PHOTO" ? (
              <img
                src={currentFileUrl}
                alt="Tu respuesta"
                loading="lazy"
                decoding="async"
                style={{
                  width: "100%",
                  borderRadius: 10,
                  height: "auto",
                  objectFit: isSticker ? "contain" : "cover",
                  background: "rgba(0,0,0,0.12)",
                  maxHeight: isSticker ? 320 : undefined,
                }}
              />
            ) : (
              <audio controls preload="none" src={currentFileUrl} style={{ width: "100%" }} />
            )
          )}
          <p className="vote-card-desc" style={{ marginTop: "0.75rem" }}>Respuesta congelada (etapa preliminar cerrada).</p>
        </div>
      )}

      {showForm && (
        <div className="vote-card-body">
          {description && <p className="vote-card-desc">{description}</p>}

          <form onSubmit={handleSubmit}>
            {type === "TEXT" && (
              <textarea
                placeholder="Escribí tu respuesta"
                value={textAnswer}
                onChange={(e) => setTextAnswer(e.target.value)}
                required
                rows={3}
              />
            )}

            {type === "TEXT3" && (
              <>
                <textarea
                  placeholder="Respuesta 1"
                  value={textAnswer}
                  onChange={(e) => setTextAnswer(e.target.value)}
                  required
                  rows={2}
                />
                <textarea
                  placeholder="Respuesta 2"
                  value={textAnswer2}
                  onChange={(e) => setTextAnswer2(e.target.value)}
                  required
                  rows={2}
                />
                <textarea
                  placeholder="Respuesta 3"
                  value={textAnswer3}
                  onChange={(e) => setTextAnswer3(e.target.value)}
                  required
                  rows={2}
                />
              </>
            )}

            {isFileType && (
              <>
                {editing && currentFileUrl && (
                  <p className="vote-card-current-file">
                    Archivo actual:{" "}
                    <a href={currentFileUrl} target="_blank" rel="noreferrer">
                      verlo
                    </a>{" "}
                    (subí uno nuevo solo si querés reemplazarlo)
                  </p>
                )}
                {isSticker && (
                  <p className="vote-card-desc" style={{ margin: 0, fontSize: "0.85rem" }}>
                    Acepta imágenes y stickers (incluye WebP estático/animado y GIF).
                  </p>
                )}
                <input
                  type="file"
                  accept={fileAccept}
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  required={!editing}
                />
              </>
            )}

            {error && <p className="vote-card-error">{error}</p>}

            <div className="vote-card-actions">
              <button type="submit" disabled={status === "sending"}>
                {status === "sending" ? "Guardando..." : editing ? "Guardar cambios" : "Votar"}
              </button>
              {editing && (
                <button type="button" className="vote-card-cancel" onClick={cancelEditing}>
                  Cancelar
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
