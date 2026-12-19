"use client";

import { useEffect, useMemo, useState } from "react";

type CategoryType = "TEXT" | "TEXT3" | "PHOTO" | "AUDIO";
type TextProposal = { key: string; textValue: string; count: number };
type FileProposal = { key: string; fileUrl: string; sourceVoteId: string; count: number };
type DraftOption = { textValue?: string | null; fileUrl?: string | null; sourceVoteId?: string | null; proposalCount: number; isManual: boolean };

type CategoryPayload = {
  id: string;
  name: string;
  description: string | null;
  type: CategoryType;
  totalVotes: number;
  finalVotesCount: number;
  options: { id: string; textValue: string | null; fileUrl: string | null; sortOrder: number; proposalCount: number; isManual: boolean; sourceVoteId: string | null }[];
  proposals: TextProposal[] | FileProposal[];
};

type Payload = { preliminaryClosed: boolean; finalOptionsPublishedAt: string | null; published: boolean; categories: CategoryPayload[] };

const TYPE_LABEL: Record<CategoryType, string> = { TEXT: "Texto", TEXT3: "Texto (3 campos)", PHOTO: "Foto", AUDIO: "Audio" };

function normText(v: string) { return v.trim().replace(/\s+/g, " "); }
function keyText(v: string) { return normText(v).toLocaleLowerCase("es"); }

export default function FinalPrepClient() {
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, DraftOption[]>>({});
  const [excluded, setExcluded] = useState<Record<string, Record<string, boolean>>>({});
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [manualName, setManualName] = useState("");
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [correctingOptionId, setCorrectingOptionId] = useState<string | null>(null);
  const [correctionName, setCorrectionName] = useState("");
  const [correcting, setCorrecting] = useState(false);
  const [addingOption, setAddingOption] = useState(false);


  async function load(selectId?: string | null) {
    setLoading(true);
    setError(null);
    const res = await fetch("/api/admin/final-prep", { cache: "no-store" });
    setLoading(false);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? "No se pudo cargar la preparación.");
      return;
    }
    const payload = (await res.json()) as Payload;
    setData(payload);
    setSelectedId((prev) => selectId ?? prev ?? payload.categories[0]?.id ?? null);
    setDrafts((prev) => {
      const next = { ...prev };
      for (const c of payload.categories) {
        next[c.id] = c.options.map((o) => ({ textValue: o.textValue, fileUrl: o.fileUrl, sourceVoteId: o.sourceVoteId, proposalCount: o.proposalCount ?? 0, isManual: o.isManual ?? false }));
      }
      return next;
    });
    setExcluded((prev) => {
      const next = { ...prev };
      for (const c of payload.categories) next[c.id] = next[c.id] ?? {};
      return next;
    });
  }

  useEffect(() => { void load(); }, []);

  const selected = useMemo(() => data?.categories.find((c) => c.id === selectedId) ?? null, [data, selectedId]);
  const currentDraft = selected ? (drafts[selected.id] ?? []) : [];
  const currentExcluded = selected ? (excluded[selected.id] ?? {}) : {};
  const published = Boolean(data?.published);
  const locked = published || (selected?.finalVotesCount ?? 0) > 0;
  const canCorrectPublished = published && (selected?.finalVotesCount ?? 0) === 0;
  const busy = correcting || addingOption;


  function setDraftFor(catId: string, next: DraftOption[]) { setDrafts((p) => ({ ...p, [catId]: next })); }
  function togglePick(key: string) { setPicked((p) => ({ ...p, [key]: !p[key] })); }
  function clearPicked(keys: string[]) { setPicked((p) => { const n = { ...p }; keys.forEach((k) => delete n[k]); return n; }); }

  function addTextOptionFromSelected() {
    if (!selected) return;
    const proposals = (selected.proposals as TextProposal[]).filter((p) => picked[p.key] && !currentExcluded[p.key]);
    if (proposals.length === 0) return;
    const name = normText(manualName) || proposals.sort((a,b)=>b.count-a.count)[0].textValue;
    if (!name) return;
    const exists = currentDraft.some((o) => keyText(o.textValue || "") === keyText(name));
    if (exists) { setLocalError("Ya existe una opción con ese nombre."); return; }
    const count = proposals.reduce((s, p) => s + p.count, 0);
    setDraftFor(selected.id, [...currentDraft, { textValue: name, proposalCount: count, isManual: !proposals.some((p) => keyText(p.textValue) === keyText(name)) || proposals.length > 1 || Boolean(normText(manualName)) }]);
    setManualName("");
    clearPicked(proposals.map((p) => p.key));
    setLocalError(null);
  }

  function addManualTextOption() {
    if (!selected) return;
    const name = normText(manualName);
    if (!name) return;
    if (currentDraft.some((o) => keyText(o.textValue || "") === keyText(name))) { setLocalError("Ya existe una opción con ese nombre."); return; }
    setDraftFor(selected.id, [...currentDraft, { textValue: name, proposalCount: 0, isManual: true }]);
    setManualName("");
    setLocalError(null);
  }

  function addFileOption(file: FileProposal) {
    if (!selected) return;
    if (currentDraft.some((o) => o.fileUrl === file.fileUrl)) { setLocalError("Ese archivo ya fue agregado."); return; }
    setDraftFor(selected.id, [...currentDraft, { fileUrl: file.fileUrl, sourceVoteId: file.sourceVoteId, proposalCount: file.count, isManual: false }]);
    setLocalError(null);
  }

  function removeOption(index: number) { if (!selected) return; const next = [...currentDraft]; next.splice(index, 1); setDraftFor(selected.id, next); }
  function moveOption(index: number, dir: -1 | 1) { if (!selected) return; const j = index + dir; if (j < 0 || j >= currentDraft.length) return; const next = [...currentDraft]; const [it] = next.splice(index, 1); next.splice(j, 0, it); setDraftFor(selected.id, next); }
  function updateOptionName(index: number, value: string) { if (!selected) return; const next = [...currentDraft]; next[index] = { ...next[index], textValue: value }; setDraftFor(selected.id, next); }
  function toggleExclude(key: string) { if (!selected) return; setExcluded((p) => ({ ...p, [selected.id]: { ...(p[selected.id] ?? {}), [key]: !p[selected.id]?.[key] } })); setPicked((p) => ({ ...p, [key]: false })); }

  async function saveDraft() {
    if (!selected) return;
    setSaving(true); setLocalError(null); setMessage(null);
    const options = currentDraft.map((o) => ({ ...o, textValue: typeof o.textValue === "string" ? normText(o.textValue) : o.textValue }));
    const res = await fetch("/api/admin/final-prep", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ categoryId: selected.id, options }) });
    setSaving(false);
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { setLocalError(d.error ?? "No se pudo guardar el borrador."); return; }
    setMessage("Borrador guardado.");
    await load(selected.id);
  }

  async function renamePublishedOption(optionId: string) {
    if (!selected) return;
    const name = normText(correctionName);
    if (!name) { setLocalError("El nombre de la opción no puede estar vacío."); return; }
    const categoryId = selected.id;
    setCorrecting(true); setLocalError(null); setMessage(null);
    const res = await fetch(`/api/admin/final-prep/options/${encodeURIComponent(optionId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ textValue: name }),
    });
    setCorrecting(false);
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { setLocalError(d.error ?? "No se pudo corregir el nombre de la opción."); return; }
    setCorrectingOptionId(null); setCorrectionName("");
    setMessage("Nombre de la opción corregido.");
    await load(categoryId);
  }

  async function deletePublishedOption(optionId: string) {
    if (!selected) return;
    if (!window.confirm("¿Eliminar esta opción publicada? Esta acción no se puede deshacer.")) return;
    const categoryId = selected.id;
    setCorrecting(true); setLocalError(null); setMessage(null);
    const res = await fetch(`/api/admin/final-prep/options/${encodeURIComponent(optionId)}`, { method: "DELETE" });
    setCorrecting(false);
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { setLocalError(d.error ?? "No se pudo eliminar la opción."); return; }
    if (correctingOptionId === optionId) { setCorrectingOptionId(null); setCorrectionName(""); }
    setMessage("Opción eliminada.");
    await load(categoryId);
  }

  async function addPublishedOption(body: Record<string, string>, successMessage: string) {
    if (!selected) return null;
    const categoryId = selected.id;
    setAddingOption(true); setLocalError(null); setMessage(null);
    const res = await fetch("/api/admin/final-prep/options", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ categoryId, ...body }),
    });
    setAddingOption(false);
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { setLocalError(d.error ?? "No se pudo agregar la opción."); return null; }
    setMessage(successMessage);
    await load(categoryId);
    return true;
  }

  async function addPublishedTextOption() {
    const name = normText(manualName);
    if (!name) { setLocalError("El nombre de la opción no puede estar vacío."); return; }
    if (await addPublishedOption({ textValue: name }, "Opción agregada.")) setManualName("");
  }

  async function addPublishedFileOption(file: FileProposal) {
    await addPublishedOption({ fileUrl: file.fileUrl }, "Opción agregada.");
  }

  async function publish() {
    if (!data) return;
    const missing = data.categories.filter((c) => (drafts[c.id] ?? c.options).length === 0).map((c) => c.name);
    if (missing.length > 0) { setLocalError(`Antes de publicar prepará opciones para: ${missing.join(", ")}`); return; }
    const summary = data.categories.map((c) => `- ${c.name}: ${(drafts[c.id] ?? []).length} opción(es)`).join("\n");
    if (!window.confirm(`Vas a publicar la Votación Final. Esta acción dejará las opciones definitivas y no se podrán recalcular automáticamente.\n\n${summary}\n\n¿Confirmás la publicación?`)) return;
    setPublishing(true); setLocalError(null); setMessage(null);
    const res = await fetch("/api/admin/final-prep/publish", { method: "POST" });
    setPublishing(false);
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { setLocalError(d.error ?? "No se pudo publicar."); return; }
    setMessage("Votación final publicada.");
    await load(selectedId);
  }

  if (loading && !data) return <p className="vote-card-desc">Cargando preparación...</p>;
  if (error) return <p className="vote-card-error">{error}</p>;
  if (!data) return null;

  const isText = selected?.type === "TEXT" || selected?.type === "TEXT3";

  return (
    <div className="admin-layout final-prep-layout">
      <section className="admin-card admin-card-wide">
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.75rem", alignItems: "center" }}>
          <span className="final-vote-badge">Preliminar: {data.preliminaryClosed ? "cerrada" : "abierta"}</span>
          <span className="final-vote-badge">Estado: {data.published ? "publicada" : "borrador"}</span>
          {data.finalOptionsPublishedAt && <span className="final-vote-badge">Publicada: {new Date(data.finalOptionsPublishedAt).toLocaleString("es-AR")}</span>}
        </div>
        {!data.preliminaryClosed && <p className="vote-card-error">La votación preliminar todavía está abierta. Cerrala para poder preparar la final.</p>}
        {data.published && <p className="profile-message">La preparación está publicada. Las opciones ya son el snapshot oficial.</p>}
        <div className="admin-category-actions" style={{ justifyContent: "flex-start", marginTop: "0.75rem" }}>
          <button type="button" className="vote-card-edit-link" onClick={() => setShowPreview((v) => !v)}>{showPreview ? "Ocultar vista previa" : "Vista previa"}</button>
          <button type="button" onClick={() => void publish()} disabled={publishing || data.published || !data.preliminaryClosed}>{publishing ? "Publicando..." : "Publicar Votación Final"}</button>
          <button type="button" className="vote-card-edit-link" onClick={() => void load(selectedId)}>Actualizar</button>
        </div>
        {(localError || message) && <p className={localError ? "vote-card-error" : "profile-message"} style={{ marginTop: "0.75rem" }}>{localError ?? message}</p>}
      </section>

      <section className="admin-card final-prep-sidebar">
        <h2>Categorías</h2>
        <ul className="admin-list">
          {data.categories.map((c) => {
            const count = (drafts[c.id] ?? c.options).length;
            const ready = count > 0;
            return (
              <li key={c.id}>
                <button type="button" className={`final-prep-cat ${selectedId === c.id ? "is-active" : ""}`} onClick={() => { setSelectedId(c.id); setLocalError(null); setMessage(null); }}>
                  <span className="final-prep-cat-name">{c.name}</span>
                  <span className="final-prep-cat-meta">{TYPE_LABEL[c.type]} · {count} opc. · {ready ? "preparada" : "pendiente"}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="admin-card final-prep-main">
        {!selected ? <p className="respuestas-empty">Seleccioná una categoría.</p> : (
          <>
            <div className="final-results-header" style={{ marginBottom: "0.75rem" }}>
              <div className="final-results-heading">
                <span className="vote-card-type">{TYPE_LABEL[selected.type]}</span>
                <h2>{selected.name}</h2>
                {selected.description && <p className="vote-card-desc">{selected.description}</p>}
              </div>
              <span className="final-vote-badge">{selected.totalVotes} propuestas</span>
            </div>

            {locked && <p className="vote-card-desc" style={{ marginBottom: "0.75rem" }}>{canCorrectPublished ? "Publicada: corrección excepcional habilitada para categorías sin votos." : published ? "Publicada: no editable." : "Esta categoría tiene votos finales y no puede modificarse."}</p>}


            <div className="final-prep-columns">
              <div>
                <h3 className="final-prep-subtitle">Propuestas preliminares</h3>
                {isText ? (
                  <div className="final-prep-proposals">
                    {(selected.proposals as TextProposal[]).length === 0 ? <p className="respuestas-empty">Sin propuestas.</p> : (selected.proposals as TextProposal[]).map((p) => {
                      const isExcluded = Boolean(currentExcluded[p.key]);
                      return (
                        <label key={p.key} className={`final-prep-proposal ${isExcluded ? "is-excluded" : ""}`}>
                          <input type="checkbox" checked={Boolean(picked[p.key])} disabled={locked || isExcluded} onChange={() => togglePick(p.key)} />
                          <span className="final-prep-proposal-name">{p.textValue}</span>
                          <span className="final-prep-count">{p.count}</span>
                          <button type="button" className="vote-card-edit-link" disabled={locked} onClick={(e) => { e.preventDefault(); toggleExclude(p.key); }}>{isExcluded ? "Restaurar" : "Excluir"}</button>
                        </label>
                      );
                    })}
                    <div className="admin-form" style={{ marginTop: "0.75rem" }}>
                      <label>Nombre definitivo / opción manual
                        <input value={manualName} onChange={(e) => setManualName(e.target.value)} placeholder="Ej: Spider-Man" disabled={canCorrectPublished ? busy : locked || !data.preliminaryClosed} />
                      </label>
                      <div className="admin-category-actions" style={{ justifyContent: "flex-start" }}>
                        <button type="button" onClick={addTextOptionFromSelected} disabled={locked || !data.preliminaryClosed}>Agrupar seleccionadas</button>
                        <button
                          type="button"
                          className="vote-card-edit-link"
                          onClick={() => canCorrectPublished ? void addPublishedTextOption() : addManualTextOption()}
                          disabled={canCorrectPublished ? busy : locked || !data.preliminaryClosed}
                        >
                          {canCorrectPublished ? "Agregar opción" : "Agregar opción manual"}
                        </button>

                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="final-prep-media-list">
                    {(selected.proposals as FileProposal[]).length === 0 ? <p className="respuestas-empty">Sin propuestas.</p> : (selected.proposals as FileProposal[]).map((p) => {
                      const isExcluded = Boolean(currentExcluded[p.key]);
                      const already = currentDraft.some((o) => o.fileUrl === p.fileUrl);
                      return (
                        <div key={p.key} className={`final-prep-media ${isExcluded ? "is-excluded" : ""}`}>
                          {selected.type === "PHOTO" ? <img src={p.fileUrl} alt="Propuesta" className="final-prep-media-thumb" loading="lazy" decoding="async" style={{ objectFit: "contain", background: "rgba(0,0,0,0.12)" }} /> : <audio controls preload="none" src={p.fileUrl} className="final-results-audio" />}
                          <div className="final-prep-media-meta">
                            <span className="final-prep-count">{p.count} propuesta(s)</span>
                            <div className="admin-category-actions" style={{ justifyContent: "flex-start" }}>
                              <button
                                type="button"
                                onClick={() => canCorrectPublished ? void addPublishedFileOption(p) : addFileOption(p)}
                                disabled={canCorrectPublished ? busy || already : locked || isExcluded || already}
                              >
                                {already ? "Agregada" : "Agregar a final"}
                              </button>

                              <button type="button" className="vote-card-edit-link" disabled={locked} onClick={() => toggleExclude(p.key)}>{isExcluded ? "Restaurar" : "Excluir"}</button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <h3 className="final-prep-subtitle">Opciones definitivas {published ? "(publicadas)" : "(borrador)"}</h3>
                {canCorrectPublished && (
                  <p className="profile-message" style={{ marginBottom: "0.75rem" }}>
                    Corrección excepcional: esta categoría está publicada y no tiene votos. Podés agregar, corregir o eliminar opciones sin volver a publicar.
                  </p>
                )}
                {currentDraft.length === 0 ? <p className="respuestas-empty">No hay opciones preparadas.</p> : (
                  <ul className="final-prep-options">
                    {currentDraft.map((o, idx) => {
                      const optionId = selected.options[idx]?.id;
                      return (
                        <li key={`${o.fileUrl ?? o.textValue ?? "opt"}-${idx}`} className="final-prep-option">
                          <div className="final-prep-option-main">
                            <span className="final-prep-index">{idx + 1}</span>
                            {isText ? (
                              <input value={o.textValue ?? ""} onChange={(e) => updateOptionName(idx, e.target.value)} disabled={locked || !data.preliminaryClosed} />
                            ) : (
                              <div className="final-prep-option-media">
                                {selected.type === "PHOTO" ? (
                                  <img src={o.fileUrl ?? ""} alt="Opción" className="final-prep-media-thumb" loading="lazy" decoding="async" style={{ objectFit: "contain", background: "rgba(0,0,0,0.12)" }} />
                                ) : (
                                  <audio controls preload="none" src={o.fileUrl ?? ""} className="final-results-audio" />
                                )}
                              </div>
                            )}
                          </div>
                          <div className="final-prep-option-meta">
                            <span className="final-prep-count">{o.proposalCount} propuesta(s){o.isManual ? " · manual" : ""}</span>
                            <div className="admin-category-actions" style={{ justifyContent: "flex-start" }}>
                              <button type="button" className="vote-card-edit-link" disabled={locked || idx === 0} onClick={() => moveOption(idx, -1)}>Subir</button>
                              <button type="button" className="vote-card-edit-link" disabled={locked || idx === currentDraft.length - 1} onClick={() => moveOption(idx, 1)}>Bajar</button>
                              <button type="button" className="admin-delete-btn" disabled={locked} onClick={() => removeOption(idx)}>Quitar</button>
                            </div>
                            {canCorrectPublished && optionId && (
                              <div className="final-prep-correction">
                                {isText && correctingOptionId !== optionId && (
                                  <button
                                    type="button"
                                    className="vote-card-edit-link"
                                    disabled={busy}
                                    onClick={() => { setCorrectingOptionId(optionId); setCorrectionName(o.textValue ?? ""); setLocalError(null); setMessage(null); }}
                                  >
                                    Corregir nombre
                                  </button>
                                )}
                                {isText && correctingOptionId === optionId && (
                                  <div className="admin-category-actions" style={{ justifyContent: "flex-start" }}>
                                    <input
                                      className="final-prep-correction-input"
                                      aria-label="Nombre corregido"
                                      value={correctionName}
                                      onChange={(e) => setCorrectionName(e.target.value)}
                                      disabled={busy}
                                    />
                                    <button type="button" disabled={busy} onClick={() => void renamePublishedOption(optionId)}>{correcting ? "Guardando..." : "Guardar nombre"}</button>
                                    <button type="button" className="vote-card-edit-link" disabled={busy} onClick={() => { setCorrectingOptionId(null); setCorrectionName(""); }}>Cancelar</button>
                                  </div>
                                )}
                                <button type="button" className="admin-delete-btn" disabled={busy} onClick={() => void deletePublishedOption(optionId)}>Eliminar opción</button>
                              </div>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <div className="admin-category-actions" style={{ justifyContent: "flex-start", marginTop: "0.75rem" }}>
                  <button type="button" onClick={() => void saveDraft()} disabled={saving || locked || !data.preliminaryClosed}>{saving ? "Guardando..." : "Guardar borrador de categoría"}</button>
                </div>
              </div>

            </div>
          </>
        )}
      </section>

      {showPreview && (
        <section className="admin-card admin-card-wide">
          <h2>Vista previa (participantes)</h2>
          <p className="vote-card-desc" style={{ marginBottom: "0.75rem" }}>Así verán las opciones en /votacion-final (según el borrador actual en pantalla).</p>
          <div className="votar-grid">
            {data.categories.map((c) => {
              const opts = drafts[c.id] ?? [];
              return (
                <div key={c.id} className="vote-card final-vote-card">
                  <div className="vote-card-header" style={{ cursor: "default" }}>
                    <div className="vote-card-header-text"><h2>{c.name}</h2>{c.description && <p className="vote-card-desc">{c.description}</p>}</div>
                    <span className="final-vote-badge">{opts.length} opciones</span>
                  </div>
                  <div className="vote-card-body">
                    {(c.type === "TEXT" || c.type === "TEXT3") ? (
                      <div className="final-text-options">{opts.length === 0 ? <p className="respuestas-empty">Sin opciones.</p> : opts.map((o, i) => <div key={i} className="final-text-option"><span className="final-option-label">{o.textValue}</span></div>)}</div>
                    ) : c.type === "PHOTO" ? (
                      <div className="final-photo-grid">{opts.length === 0 ? <p className="respuestas-empty">Sin opciones.</p> : opts.map((o, i) => <div key={i} className="final-photo-option"><img src={o.fileUrl ?? ""} alt="Opción" className="final-photo-img" loading="lazy" decoding="async" style={{ objectFit: "contain", background: "rgba(0,0,0,0.12)" }} /></div>)}</div>
                    ) : (
                      <div className="final-audio-list">{opts.length === 0 ? <p className="respuestas-empty">Sin opciones.</p> : opts.map((o, i) => <div key={i} className="final-audio-option"><div className="final-audio-top"><span className="final-audio-label">Opción {i + 1}</span></div><audio controls preload="none" src={o.fileUrl ?? ""} className="final-audio-player" /></div>)}</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
