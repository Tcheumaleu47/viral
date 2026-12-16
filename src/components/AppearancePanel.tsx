import { useState } from "react";
import { APPEARANCE_DEFAULT, BASE_HUE, applyAppearance, loadAppearance, saveAppearance } from "../appearance";
import type { Appearance, Theme } from "../appearance";
import "./appearance.css";

// Le choix s'applique tout de suite à tout le site, et il est gardé pour ce compte
function useAppearance(userId: string) {
  const [value, setValue] = useState<Appearance>(() => loadAppearance(userId));
  const change = (patch: Partial<Appearance>) => {
    const next = { ...value, ...patch };
    setValue(next);
    saveAppearance(userId, next);
    applyAppearance(next);
  };
  return [value, change] as const;
}

/* ---------- 🎨 Couleur du site ---------- */
const COLORS: { name: string; hue: number }[] = [
  { name: "Violet", hue: BASE_HUE },
  { name: "Bleu", hue: 215 },
  { name: "Cyan", hue: 190 },
  { name: "Vert", hue: 150 },
  { name: "Or", hue: 45 },
  { name: "Orange", hue: 22 },
  { name: "Rouge", hue: 355 },
  { name: "Rose", hue: 325 },
];

// Couleur affichée pour une teinte (même saturation que le violet d'origine)
const swatch = (hue: number) => `hsl(${hue} 88% 66%)`;

function hueOf(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return BASE_HUE;
  const d = max - min;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return Math.round((h * 60 + 360) % 360);
}

export function ColorTab({ userId }: { userId: string }) {
  const [value, change] = useAppearance(userId);
  const preset = COLORS.find((c) => c.hue === value.hue);

  return (
    <section className="st-card">
      <h3>🎨 Couleur du site</h3>
      <p className="st-help">
        Change la couleur principale : boutons, dégradés, onglets, curseurs… Tout le site change d'un coup. Tes photos et vidéos gardent leurs vraies couleurs.
      </p>

      <div className="ap-colors">
        {COLORS.map((c) => (
          <button key={c.name} type="button" className={`ap-color${value.hue === c.hue ? " on" : ""}`} onClick={() => change({ hue: c.hue })}>
            <span data-true-colors style={{ background: `linear-gradient(135deg, ${swatch(c.hue)}, hsl(${(c.hue + 80) % 360} 70% 52%))` }} />
            {c.name}
          </button>
        ))}
        <label className={`ap-color ap-custom${preset ? "" : " on"}`}>
          <span data-true-colors style={{ background: swatch(value.hue) }}>
            <input type="color" value={hslToHex(value.hue)} onChange={(e) => change({ hue: hueOf(e.target.value) })} />
          </span>
          Ma couleur
        </label>
      </div>

      <div className="ap-sample">
        <span className="ap-sample-btn">Bouton principal</span>
        <span className="ap-sample-chip">Onglet choisi</span>
        <span className="ap-sample-bar">
          <i />
        </span>
      </div>

      <div className="st-actions">
        <button type="button" className="st-ghost" onClick={() => change({ hue: BASE_HUE })} disabled={value.hue === BASE_HUE}>
          ↩️ Couleur d'origine
        </button>
      </div>
    </section>
  );
}

function hslToHex(hue: number) {
  const s = 0.88;
  const l = 0.66;
  const f = (n: number) => {
    const k = (n + hue / 30) % 12;
    const c = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/* ---------- 🖥️ Interface ---------- */
const THEMES: { id: Theme; name: string; hint: string; colors: [string, string, string] }[] = [
  { id: "dark", name: "🌙 Sombre", hint: "L'interface d'origine.", colors: ["#0d0f1f", "#1b1d36", "#7c5cf5"] },
  { id: "light", name: "☀️ Clair", hint: "Fond clair, idéal en journée.", colors: ["#eceef8", "#ffffff", "#7c5cf5"] },
  { id: "oled", name: "🖤 Noir profond", hint: "Noir intense, repose les yeux le soir.", colors: ["#000000", "#0c0c12", "#6a4fd8"] },
  { id: "neon", name: "⚡ Néon", hint: "Couleurs plus vives et contrastées.", colors: ["#0a0b1a", "#1c1f40", "#9b6bff"] },
];
const SIZES: Appearance["size"][] = [90, 100, 110, 120];
const FONTS = ["", "DejaVu Sans", "Liberation Sans", "Noto Sans Display", "DejaVu Serif", "C059"];

export function InterfaceTab({ userId }: { userId: string }) {
  const [value, change] = useAppearance(userId);

  return (
    <>
      <section className="st-card">
        <h3>🖥️ Thème de l'interface</h3>
        <p className="st-help">Change toute l'ambiance du site. Ça s'applique tout de suite, essaie !</p>
        <div className="ap-themes">
          {THEMES.map((t) => (
            <button key={t.id} type="button" className={`ap-theme${value.theme === t.id ? " on" : ""}`} onClick={() => change({ theme: t.id })}>
              <span className="ap-mock" data-true-colors style={{ background: t.colors[0] }}>
                <i className="ap-mock-side" style={{ background: t.colors[1] }} />
                <i className="ap-mock-card" style={{ background: t.colors[1] }}>
                  <b style={{ background: t.colors[2] }} />
                </i>
              </span>
              <strong>{t.name}</strong>
              <small>{t.hint}</small>
            </button>
          ))}
        </div>
      </section>

      <section className="st-card">
        <h3>🔠 Taille et police</h3>
        <p className="ap-label">Taille de l'interface</p>
        <div className="ap-chips">
          {SIZES.map((s) => (
            <button key={s} type="button" className={value.size === s ? "on" : ""} onClick={() => change({ size: s })}>
              {s === 90 ? "Compacte" : s === 100 ? "Normale" : s === 110 ? "Grande" : "Très grande"} · {s} %
            </button>
          ))}
        </div>

        <p className="ap-label">Police de l'interface</p>
        <div className="ap-chips">
          {FONTS.map((f) => (
            <button key={f || "origine"} type="button" style={f ? { fontFamily: f } : undefined} className={value.font === f ? "on" : ""} onClick={() => change({ font: f })}>
              {f || "D'origine"}
            </button>
          ))}
        </div>

        <label className="st-check ap-calm">
          <input type="checkbox" checked={value.calm} onChange={(e) => change({ calm: e.target.checked })} />
          Réduire les animations (plus rapide sur un ordinateur lent)
        </label>

        <div className="st-actions">
          <button
            type="button"
            className="st-ghost"
            onClick={() => change({ theme: APPEARANCE_DEFAULT.theme, size: APPEARANCE_DEFAULT.size, font: APPEARANCE_DEFAULT.font, calm: APPEARANCE_DEFAULT.calm })}
          >
            ↩️ Interface d'origine
          </button>
        </div>
      </section>
    </>
  );
}