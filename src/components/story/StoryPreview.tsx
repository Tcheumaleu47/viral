import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import type { Picture, StorySettings } from "./settings";

interface Props {
  active: boolean;
  settings: StorySettings;
  images: Picture[];
  intro: Picture | null;
  overlay: Picture | null;
}

// Aperçu rapide dans le navigateur : le MP4 final est créé par le serveur
function StoryPreview({ active, settings: s, images, intro, overlay }: Props) {
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);

  const words = s.script.trim() ? s.script.trim().split(/\s+/) : [];
  const spoken = (words.length / 150) * 60 / s.speed + (s.voiceAfterIntro ? s.introSeconds : 0);
  const total = Math.min(600, Math.max(5, s.voice ? spoken : s.duration, s.introSeconds + 1));

  useEffect(() => {
    if (!active) setPlaying(false);
  }, [active]);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const delta = (now - last) / 1000;
      last = now;
      setTime((t) => (t + delta >= total ? 0 : t + delta));
    }, 50);
    return () => window.clearInterval(timer);
  }, [playing, total]);

  const t = Math.min(time, total);
  const inIntro = t < s.introSeconds;
  const picture = inIntro
    ? (intro ?? images[0])
    : images[Math.floor((t - s.introSeconds) / s.imageSeconds) % (images.length || 1)];

  const captionStart = s.voice ? (s.voiceAfterIntro ? s.introSeconds : 0) : s.title ? s.introSeconds : 0;
  const progress = (t - captionStart) / Math.max(1, total - captionStart);
  const index = Math.floor(progress * words.length);
  const caption =
    s.subtitles && progress >= 0 && !(s.title && inIntro)
      ? words.slice(index - (index % 5), index - (index % 5) + 5).join(" ")
      : "";

  const opacity = t < s.overlayStart ? 0 : s.overlayFade ? Math.min(1, (t - s.overlayStart) / s.overlayFade) : 1;
  const { look } = s;
  const sides: Record<string, CSSProperties> = {
    left: { left: "3%" }, center: { left: "50%", translate: "-50% 0" }, right: { right: "3%" },
  };
  const heights: Record<string, CSSProperties> = {
    bottom: { bottom: 0 }, center: { top: `${(100 - s.overlayHeight) / 2}%` }, top: { top: 0 },
  };
  const horizontal = sides[s.overlayX];
  const vertical = heights[s.overlayY];

  return (
    <div className="story-preview">
      <div className={`story-frame ${s.format}`}>
        <div className="story-scene">
          {picture ? (
            <img className="story-bg" src={picture.url} alt="" style={{
              objectFit: s.fit as "cover" | "contain",
              filter: `brightness(${1 + look.brightness * 1.6}) contrast(${look.contrast}) saturate(${look.saturation}) sepia(${look.sepia ? 1 : 0})`,
            }} />
          ) : (
            <p className="story-empty">Ajoute tes images</p>
          )}
          {look.vignette && <div className="story-vignette" />}
          {overlay && (
            <img className="story-overlay" src={overlay.url} alt=""
              style={{ height: `${s.overlayHeight}%`, opacity, ...horizontal, ...vertical }} />
          )}
          {s.title && inIntro && (
            <p className="story-title" style={{ transform: `translateY(-50%) scale(${Math.min(1, 0.35 + (0.65 * t) / (s.introSeconds * 0.85))})` }}>
              {s.title}
            </p>
          )}
          {caption && (
            <p className="story-caption" style={{ fontSize: `${(7.5 * s.subtitleSize) / 100}cqh`, textTransform: s.uppercase ? "uppercase" : "none" }}>
              {caption}
            </p>
          )}
        </div>
      </div>
      <div className="story-controls">
        <button type="button" onClick={() => setPlaying(!playing)}>{playing ? "Pause" : "▶ Aperçu"}</button>
        <input type="range" aria-label="Position dans l'aperçu" min={0} max={total} step={0.1} value={t}
          onChange={(e) => setTime(Number(e.target.value))} />
        <span>{Math.floor(t)} / {Math.round(total)} s</span>
      </div>
      <p className="story-note">Aperçu approximatif et sans son : durée, couleurs et sous-titres peuvent différer un peu du MP4.</p>
    </div>
  );
}

export default StoryPreview;
