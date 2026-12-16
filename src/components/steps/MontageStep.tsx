import { useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import TimelineEditor from "../TimelineEditor";
import type { Format, MediaItem, TimelineItem } from "../../types";
import type { ScriptMode } from "./shared";
import { estimateSeconds, formatDuration } from "./shared";

interface MontageStepProps {
  format: Format;
  platform: string;
  script: string;
  mode: ScriptMode;
  rate: number;
  media: MediaItem[];
  timeline: TimelineItem[];
  setTimeline: Dispatch<SetStateAction<TimelineItem[]>>;
  onGoToMedia: () => void;
}

function MontageStep({
  format,
  platform,
  script,
  mode,
  rate,
  media,
  timeline,
  setTimeline,
  onGoToMedia,
}: MontageStepProps) {
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const hasScript = mode !== "none" && script.trim().length > 0;
  const narration = Math.max(5, Math.round(estimateSeconds(script, rate)));
  const current = media.find((item) => item.id === previewId) ?? media[0] ?? null;

  function handleAdd(type: TimelineItem["type"], name: string, itemDuration = 5) {
    if (type === "text" && !hasScript) {
      setMessage("Écris d'abord ton texte à l'étape Script.");
      return;
    }
    setMessage("");

    const lastEnd = timeline
      .filter((item) => item.type === type)
      .reduce((max, item) => Math.max(max, item.start + item.duration), 0);

    const duration = type === "text" || type === "audio" ? narration : itemDuration;

    setTimeline((previous) => [
      ...previous,
      { id: crypto.randomUUID(), name, type, start: lastEnd, duration },
    ]);
  }

  function handleRemove(id: string) {
    setTimeline((previous) => previous.filter((item) => item.id !== id));
  }

  function handleMove(id: string, start: number, type: TimelineItem["type"]) {
    setTimeline((previous) =>
      previous.map((item) => (item.id === id ? { ...item, start, type } : item))
    );
  }

  function handleResize(id: string, duration: number) {
    setTimeline((previous) =>
      previous.map((item) => (item.id === id ? { ...item, duration } : item))
    );
  }

  // Remplir la timeline avec les médias, le texte et la narration
  function handleAutoFill() {
    if (timeline.length > 0 && !window.confirm("Remplacer la timeline actuelle ?")) {
      return;
    }

    const items: TimelineItem[] = [];
    let cursor = 0;

    for (const item of media) {
      items.push({
        id: crypto.randomUUID(),
        name: item.name,
        type: item.kind,
        start: cursor,
        duration: 5,
      });
      cursor += 5;
    }

    if (hasScript) {
      items.push({
        id: crypto.randomUUID(),
        name: "Texte du script",
        type: "text",
        start: 0,
        duration: narration,
      });
      items.push({
        id: crypto.randomUUID(),
        name: "Narration vocale",
        type: "audio",
        start: 0,
        duration: narration,
      });
    }

    setTimeline(items);
    setMessage(items.length === 0 ? "Il n'y a encore rien à placer : ajoute des médias ou un texte." : "");
  }

  return (
    <>
      <section className="wizard-card">
        <header className="wizard-card-head">
          <span className="wizard-num">06</span>
          <div>
            <h2>Montage</h2>
            <p>Aperçu de ta vidéo, puis organisation des éléments sur la timeline.</p>
          </div>
        </header>

        <div className="montage-layout">
          <div className="montage-preview">
            <div className={`phone-preview${format === "16:9" ? " landscape" : ""}`}>
              <div className="phone-top">
                <span>● ● ●</span>
                <span>{platform}</span>
              </div>

              <div className="video-content">
                {current && current.kind === "image" && <img src={current.url} alt={current.name} />}
                {current && current.kind === "video" && (
                  <video src={current.url} autoPlay loop muted playsInline />
                )}

                {hasScript ? (
                  <p className="video-text">{script}</p>
                ) : (
                  !current && (
                    <div className="video-empty">
                      <span>🎬</span>
                      <p>Ton aperçu apparaîtra ici.</p>
                    </div>
                  )
                )}
              </div>

              <div className="phone-bottom">
                <span>♥</span>
                <span>💬</span>
                <span>➤</span>
              </div>
            </div>

            <p className="preview-description">
              Format {format}
              {hasScript && ` · narration ≈ ${formatDuration(narration)}`}
            </p>
          </div>

          <div className="montage-side">
            <h3>Médias</h3>

            {media.length === 0 ? (
              <p className="step-info">Aucun média ajouté pour l'instant.</p>
            ) : (
              <div className="montage-thumbs">
                {media.map((item) => (
                  <button
                    key={item.id}
                    className={current?.id === item.id ? "selected" : ""}
                    onClick={() => setPreviewId(item.id)}
                    title={`Voir « ${item.name} » dans l'aperçu`}
                  >
                    {item.kind === "image" ? (
                      <img src={item.url} alt={item.name} />
                    ) : (
                      <video src={item.url} muted playsInline />
                    )}
                  </button>
                ))}
              </div>
            )}

            <div className="montage-actions">
              <button className="step-action" onClick={handleAutoFill}>
                ⚡ Remplir la timeline automatiquement
              </button>
              <button className="step-action secondary" onClick={onGoToMedia}>
                ＋ Ajouter des médias
              </button>
            </div>

            {message && <p className="message warn-message">{message}</p>}
          </div>
        </div>
      </section>

      <TimelineEditor
        items={timeline}
        onAdd={handleAdd}
        onRemove={handleRemove}
        onMove={handleMove}
        onResize={handleResize}
        onRequestMedia={onGoToMedia}
      />
    </>
  );
}

export default MontageStep;
