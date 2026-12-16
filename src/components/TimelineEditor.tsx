import { useEffect, useRef, useState } from "react";
import type { TimelineItem } from "../types";
import "./TimelineEditor.css";

interface TimelineEditorProps {
  items: TimelineItem[];
  onAdd: (type: TimelineItem["type"], name: string, duration?: number) => void;
  onRemove: (id: string) => void;
  onMove: (id: string, start: number, type: TimelineItem["type"]) => void;
  onResize: (id: string, duration: number) => void;
  onRequestMedia: () => void;
}

const TRACKS: {
  type: TimelineItem["type"];
  label: string;
  icon: string;
}[] = [
  { type: "video", label: "Vidéo", icon: "🎬" },
  { type: "image", label: "Images", icon: "🖼️" },
  { type: "audio", label: "Audio", icon: "🎵" },
  { type: "text", label: "Texte", icon: "📝" },
];

const PIXELS_PER_SECOND = 40;

function formatClock(seconds: number) {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function TimelineEditor({
  items,
  onAdd,
  onRemove,
  onMove,
  onResize,
  onRequestMedia,
}: TimelineEditorProps) {
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const timeRef = useRef(0);

  // Fin du dernier bloc : la lecture s'arrête là
  const contentEnd = Math.max(0, ...items.map((item) => item.start + item.duration));

  const totalDuration = Math.max(30, contentEnd);
  const timelineWidth = totalDuration * PIXELS_PER_SECOND;

  function seek(next: number) {
    timeRef.current = next;
    setTime(next);
  }

  // Avancer le curseur pendant la lecture
  useEffect(() => {
    if (!playing) return;

    let frame = 0;
    let last = performance.now();

    function tick(now: number) {
      const delta = (now - last) / 1000;
      last = now;

      const next = timeRef.current + delta;

      if (next >= contentEnd) {
        timeRef.current = contentEnd;
        setTime(contentEnd);
        setPlaying(false);
        return;
      }

      timeRef.current = next;
      setTime(next);
      frame = requestAnimationFrame(tick);
    }

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, contentEnd]);

  function handlePlayPause() {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (contentEnd === 0) return;
    if (timeRef.current >= contentEnd) seek(0);
    setPlaying(true);
  }

  function handleRewind() {
    setPlaying(false);
    seek(0);
  }

  function handleRulerClick(event: React.MouseEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const clicked = (event.clientX - bounds.left) / PIXELS_PER_SECOND;
    seek(Math.min(Math.max(0, clicked), totalDuration));
  }

  function handleDrop(
    event: React.DragEvent<HTMLDivElement>,
    targetType: TimelineItem["type"]
  ) {
    event.preventDefault();

    const id = event.dataTransfer.getData("text/plain");
    // Un bloc ne peut être déplacé que sur sa propre piste
    if (!items.some((item) => item.id === id && item.type === targetType)) return;

    const bounds = event.currentTarget.getBoundingClientRect();
    const start = Math.max(0, (event.clientX - bounds.left) / PIXELS_PER_SECOND);

    onMove(id, start, targetType);
  }

  // Redimensionner un bloc en tirant sur son bord droit
  function startResize(event: React.MouseEvent, item: TimelineItem) {
    event.preventDefault();
    event.stopPropagation();

    const startX = event.clientX;
    const startDuration = item.duration;

    function onMouseMove(e: MouseEvent) {
      const delta = (e.clientX - startX) / PIXELS_PER_SECOND;
      const next = Math.max(1, Math.round((startDuration + delta) * 2) / 2);
      onResize(item.id, next);
    }

    function onMouseUp() {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    }

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  }

  const playheadStyle = { left: time * PIXELS_PER_SECOND };

  return (
    <section className="timeline-panel">
      <div className="timeline-heading">
        <div>
          <h3>5. Timeline de montage 🎞️</h3>
          <p>Organise et déplace les éléments de ta vidéo.</p>
        </div>

        <span className="timeline-duration">
          Durée : {Math.ceil(contentEnd)} s
        </span>
      </div>

      <div className="timeline-toolbar">
        <button onClick={onRequestMedia}>＋ Ajouter un média</button>

        <button onClick={() => onAdd("text", "Texte du script", 5)}>
          ＋ Ajouter le texte
        </button>

        <button onClick={() => onAdd("audio", "Narration vocale", 5)}>
          ＋ Ajouter la narration
        </button>
      </div>

      <div className="timeline-player">
        <button onClick={handleRewind} title="Revenir au début">
          ⏮
        </button>

        <button
          className="timeline-play"
          onClick={handlePlayPause}
          disabled={contentEnd === 0}
        >
          {playing ? "⏸ Pause" : "▶ Lecture"}
        </button>

        <span className="timeline-clock">
          {formatClock(time)} / {formatClock(contentEnd)}
        </span>
      </div>

      <div className="timeline-scroll">
        <div className="timeline-ruler-row" style={{ width: timelineWidth + 100 }}>
          <div className="timeline-track-label">Temps</div>

          <div
            className="timeline-ruler"
            style={{ width: timelineWidth }}
            onClick={handleRulerClick}
            title="Clique pour déplacer le curseur"
          >
            {Array.from(
              { length: Math.floor(totalDuration / 5) + 1 },
              (_, index) => index * 5
            ).map((second) => (
              <div
                className="timeline-ruler-mark"
                key={second}
                style={{ left: second * PIXELS_PER_SECOND }}
              >
                <span>{second}s</span>
              </div>
            ))}

            <div className="timeline-playhead" style={playheadStyle} />
          </div>
        </div>

        {TRACKS.map((track) => {
          const trackItems = items.filter((item) => item.type === track.type);

          return (
            <div className="timeline-track-row" key={track.type}>
              <div className="timeline-track-label">
                {track.icon} {track.label}
              </div>

              <div
                className="timeline-track"
                style={{ width: timelineWidth }}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => handleDrop(event, track.type)}
              >
                {trackItems.length === 0 && (
                  <span className="timeline-empty">Dépose un élément ici</span>
                )}

                {trackItems.map((item) => {
                  const isActive =
                    time >= item.start && time < item.start + item.duration;

                  return (
                    <div
                      className={`timeline-clip timeline-clip-${item.type}${
                        isActive && (playing || time > 0) ? " timeline-clip-active" : ""
                      }`}
                      key={item.id}
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.setData("text/plain", item.id);
                        event.dataTransfer.effectAllowed = "move";
                      }}
                      title={`${item.name} · ${item.duration} s`}
                      style={{
                        left: item.start * PIXELS_PER_SECOND,
                        width: Math.max(55, item.duration * PIXELS_PER_SECOND),
                      }}
                    >
                      <span className="timeline-clip-name">{item.name}</span>

                      <button
                        className="timeline-delete"
                        onClick={() => onRemove(item.id)}
                        title="Supprimer cet élément"
                        aria-label={`Supprimer ${item.name}`}
                      >
                        ×
                      </button>

                      <div
                        className="timeline-resize"
                        onMouseDown={(event) => startResize(event, item)}
                        title="Tire pour changer la durée"
                      />
                    </div>
                  );
                })}

                <div className="timeline-playhead" style={playheadStyle} />
              </div>
            </div>
          );
        })}
      </div>

      <p className="timeline-help">
        💡 Fais glisser un bloc pour le déplacer, ou tire sur son bord droit pour
        changer sa durée. Clique sur la règle du temps pour placer le curseur.
      </p>
    </section>
  );
}

export default TimelineEditor;
