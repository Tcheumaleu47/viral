import { useEffect, useState } from "react";
import "./introHook.css";

// Hook d'intro : un titre qui grossit à chaque beat du début de la musique,
// puis disparaît quand la « vraie » musique commence.
export interface IntroHookSettings {
  on: boolean;
  text: string;
  effect: "boom" | "soft"; // boom = un saut à chaque beat ; doux = grossit en continu
  length: "auto" | "4" | "8" | "12" | "16"; // auto = jusqu'au moment où la musique démarre vraiment
  subtitles: boolean; // sous-titres affichés pendant le hook ?
  voiceAfter: boolean; // la voix commence après le hook ?
  font: string;
  color: string;
}

export const INTRO_HOOK_DEFAULT: IntroHookSettings = {
  on: false,
  text: "",
  effect: "boom",
  length: "auto",
  subtitles: false,
  voiceAfter: true,
  font: "DejaVu Serif",
  color: "#ffffff",
};

const FONTS = ["DejaVu Serif", "C059", "Liberation Sans", "Liberation Sans Narrow", "Noto Sans Display", "DejaVu Sans"];
const COLORS = ["#ffffff", "#ffd400", "#ff7a3d", "#ff5c8a", "#35d6b0", "#4dabff", "#7c6cff"];
const LENGTHS: { id: IntroHookSettings["length"]; label: string }[] = [
  { id: "auto", label: "🎵 Auto (quand la musique démarre)" },
  { id: "4", label: "4 temps" },
  { id: "8", label: "8 temps" },
  { id: "12", label: "12 temps" },
  { id: "16", label: "16 temps" },
];
const PREVIEW_STEPS = 8; // l'aperçu montre 8 beats
const BEAT_MS = 600;

interface IntroHookProps {
  value: IntroHookSettings;
  onChange: (value: IntroHookSettings) => void;
  script: string;
}

function IntroHook({ value, onChange, script }: IntroHookProps) {
  const [beat, setBeat] = useState(0);
  const set = <K extends keyof IntroHookSettings>(key: K, v: IntroHookSettings[K]) => onChange({ ...value, [key]: v });

  // Aperçu : un « beat » toutes les 0,6 s, puis on recommence
  useEffect(() => {
    if (!value.on) return;
    const timer = window.setInterval(() => setBeat((b) => (b + 1) % (PREVIEW_STEPS + 2)), BEAT_MS);
    return () => window.clearInterval(timer);
  }, [value.on]);

  const firstWords = script.trim().split(/\s+/).slice(0, 3).join(" ").replace(/[.,;:!?…]+$/, "");
  const text = (value.text.trim() || firstWords || "TON TITRE").toLocaleUpperCase("fr-FR");
  const done = beat >= PREVIEW_STEPS; // la « vraie » musique commence
  const step = Math.min(beat, PREVIEW_STEPS - 1);
  const scale = 0.32 + (0.68 * step) / (PREVIEW_STEPS - 1);

  return (
    <div className="ih">
      <div className="ih-head">
        <div>
          <p className="ih-title">🎬 Hook d'intro : titre qui grossit sur le beat</p>
          <p className="ih-help">
            Au début de la vidéo, ton titre grossit à <strong>chaque beat</strong> de la musique, puis disparaît quand la vraie musique commence.
          </p>
        </div>
        <label className="ih-switch">
          <input type="checkbox" checked={value.on} onChange={(e) => set("on", e.target.checked)} />
          <span>{value.on ? "Activé" : "Désactivé"}</span>
        </label>
      </div>

      {value.on && (
        <div className="ih-body">
          <div className="ih-settings">
            <div className="ih-field">
              <div className="ih-field-top">
                <span className="ih-field-title">✏️ Texte du hook</span>
                <span className="ih-count">{value.text.length}/60</span>
              </div>
              <div className="ih-input-wrap">
                <input
                  className="ih-input"
                  value={value.text}
                  maxLength={60}
                  placeholder={firstWords || "Ex : GHOST STORY"}
                  onChange={(e) => set("text", e.target.value)}
                />
                {value.text && (
                  <button type="button" className="ih-clear" aria-label="Effacer" onClick={() => set("text", "")}>
                    ✕
                  </button>
                )}
              </div>
              {!value.text.trim() && firstWords ? (
                <p className="ih-note">
                  Laisse vide pour utiliser le début de ton texte : <strong>« {firstWords} »</strong>
                </p>
              ) : (
                <p className="ih-note">Court et percutant : 1 à 4 mots, c'est l'idéal.</p>
              )}
            </div>

            <p className="ih-label">Effet</p>
            <div className="ih-chips">
              <button type="button" className={value.effect === "boom" ? "on" : ""} onClick={() => set("effect", "boom")}>
                💥 Boom (un saut à chaque beat)
              </button>
              <button type="button" className={value.effect === "soft" ? "on" : ""} onClick={() => set("effect", "soft")}>
                🌊 Doux (grossit en continu)
              </button>
            </div>

            <p className="ih-label">Le hook s'arrête…</p>
            <div className="ih-chips">
              {LENGTHS.map((l) => (
                <button key={l.id} type="button" className={value.length === l.id ? "on" : ""} onClick={() => set("length", l.id)}>
                  {l.label}
                </button>
              ))}
            </div>
            {value.length === "auto" && (
              <p className="ih-note">Le serveur cherche le moment où la musique « démarre » vraiment. S'il ne le trouve pas, il s'arrête après 8 temps.</p>
            )}

            <p className="ih-label">Police</p>
            <div className="ih-chips">
              {FONTS.map((f) => (
                <button key={f} type="button" style={{ fontFamily: f }} className={value.font === f ? "on" : ""} onClick={() => set("font", f)}>
                  {f}
                </button>
              ))}
            </div>

            <p className="ih-label">Couleur</p>
            <div className="ih-colors">
              {COLORS.map((c) => (
                <button key={c} type="button" aria-label={`Couleur ${c}`} className={value.color === c ? "on" : ""} style={{ background: c }} onClick={() => set("color", c)} />
              ))}
            </div>

            <label className="ih-check">
              <input type="checkbox" checked={value.subtitles} onChange={(e) => set("subtitles", e.target.checked)} />
              Afficher les sous-titres pendant le hook
            </label>
            <label className="ih-check">
              <input type="checkbox" checked={value.voiceAfter} onChange={(e) => set("voiceAfter", e.target.checked)} />
              La voix commence après le hook (sinon elle parle par-dessus)
            </label>
          </div>

          <div className="ih-stage">
            {!done ? (
              <span
                key={value.effect === "boom" ? step : "soft"}
                className={`ih-text ${value.effect}`}
                style={{
                  fontFamily: value.font,
                  color: value.color,
                  ["--ih-scale" as string]: String(scale),
                  ["--ih-total" as string]: `${PREVIEW_STEPS * BEAT_MS}ms`,
                }}
              >
                {text}
              </span>
            ) : (
              <span className="ih-drop">🎵 la musique démarre</span>
            )}
            {value.subtitles && !done && <span className="ih-sub">sous-titres…</span>}
            <div className="ih-beats" aria-hidden>
              {Array.from({ length: PREVIEW_STEPS }, (_, i) => (
                <i key={i} className={i <= beat && !done ? "on" : ""} />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default IntroHook;