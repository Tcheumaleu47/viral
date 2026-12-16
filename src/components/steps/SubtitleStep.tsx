import { useEffect, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import type { Format } from "../../types";
import SubtitleHooks, { type SubtitleHook } from "./SubtitleHooks";
import IntroHook, { INTRO_HOOK_DEFAULT, type IntroHookSettings } from "./IntroHook";

// Styles de sous-titres (les mêmes noms que dans server/story.js)
export type SubtitleStyle = "none" | "classic" | "capcut" | "karaoke" | "word";
export type SubtitleAnim = "pop" | "fade" | "slide" | "bounce" | "shake" | "zoom" | "none";

export interface SubtitleSettings {
  style: SubtitleStyle;
  uppercase: boolean;
  size: number;
  font: string;
  color: string;
  highlight: string;
  anim: SubtitleAnim;
  box: boolean;
  boxColor: string;
  boxOpacity: number;
  align: "left" | "center" | "right"; // alignement des sous-titres
  place: "bottom" | "middle" | "top"; // hauteur des sous-titres
  marks: number[]; // mise en forme de chaque mot du texte (voir MARK_BUTTONS)
  hooks: SubtitleHook[]; // effets d'accroche (mot, lettres ou image qui grossit)
  introHook: IntroHookSettings; // titre qui grossit sur le beat au début
}

export const SUBTITLE_DEFAULTS: SubtitleSettings = {
  style: "capcut",
  uppercase: true,
  size: 100,
  font: "Liberation Sans",
  color: "#ffffff",
  highlight: "#ffd400",
  anim: "pop",
  box: false,
  boxColor: "#333333",
  boxOpacity: 60,
  align: "center",
  place: "bottom",
  marks: [],
  hooks: [],
  introHook: INTRO_HOOK_DEFAULT,
};

// Mise en forme d'un mot : chaque bouton ajoute ou retire un « drapeau »
const MARK_BUTTONS: { flag: number; label: string; title: string; css: CSSProperties }[] = [
  { flag: 1, label: "G", title: "Gras", css: { fontWeight: 900 } },
  { flag: 2, label: "I", title: "Italique", css: { fontStyle: "italic" } },
  { flag: 4, label: "S", title: "Souligné", css: { textDecoration: "underline" } },
  { flag: 8, label: "B", title: "Barré", css: { textDecoration: "line-through" } },
  { flag: 16, label: "↵", title: "Retour à la ligne après ce mot", css: {} },
];

// Style d'un mot dans l'aperçu selon ses drapeaux
function markCss(flags: number): CSSProperties {
  const lines = [flags & 4 ? "underline" : "", flags & 8 ? "line-through" : ""].filter(Boolean).join(" ");
  return {
    ...(flags & 1 ? { fontWeight: 900 } : {}),
    ...(flags & 2 ? { fontStyle: "italic" } : {}),
    ...(lines ? { textDecoration: lines } : {}),
  };
}

// Modèles prêts à l'emploi : un clic règle tout, puis tout reste modifiable
const TEMPLATES: { name: string; subs: SubtitleSettings }[] = [
  { name: "⚡ Viral", subs: { ...SUBTITLE_DEFAULTS, size: 110 } },
  { name: "🔥 Explosif", subs: { ...SUBTITLE_DEFAULTS, style: "word", font: "Liberation Sans Narrow", anim: "bounce", size: 130 } },
  { name: "💬 Bulle", subs: { ...SUBTITLE_DEFAULTS, style: "karaoke", font: "DejaVu Sans", highlight: "#35d6b0", anim: "fade", box: true } },
  { name: "🍬 Bonbon", subs: { ...SUBTITLE_DEFAULTS, font: "Noto Sans Display", highlight: "#ff5c8a", anim: "slide", box: true, boxColor: "#7c6cff", boxOpacity: 85 } },
  { name: "📰 Info", subs: { ...SUBTITLE_DEFAULTS, style: "classic", color: "#000000", anim: "slide", box: true, boxColor: "#ffffff", boxOpacity: 100, size: 90 } },
  { name: "🌙 Néon", subs: { ...SUBTITLE_DEFAULTS, style: "karaoke", font: "Liberation Sans Narrow", color: "#4dabff", highlight: "#ff5c8a", anim: "zoom", size: 115 } },
  { name: "🎬 Cinéma", subs: { ...SUBTITLE_DEFAULTS, style: "classic", font: "DejaVu Serif", uppercase: false, anim: "fade", size: 90 } },
  { name: "😵 Choc", subs: { ...SUBTITLE_DEFAULTS, color: "#ffd400", highlight: "#ff7a3d", anim: "shake", size: 120 } },
];

const STYLES: { id: SubtitleStyle; label: string; hint: string }[] = [
  { id: "none", label: "🚫 Aucun", hint: "Pas de texte sur la vidéo." },
  { id: "classic", label: "Classique", hint: "La phrase s'affiche simplement." },
  { id: "capcut", label: "⚡ CapCut", hint: "2-3 mots, le mot dit change de couleur et grossit." },
  { id: "karaoke", label: "🎤 Karaoké", hint: "Le mot dit change de couleur." },
  { id: "word", label: "💥 Mot par mot", hint: "Un gros mot à la fois." },
];

// Polices installées sur l'ordinateur (les mêmes que dans server/story.js)
const FONTS = ["DejaVu Sans", "Liberation Sans", "Liberation Sans Narrow", "Noto Sans Display", "DejaVu Serif", "C059"];

const COLORS = ["#ffffff", "#ffd400", "#35d6b0", "#ff5c8a", "#7c6cff", "#ff7a3d", "#4dabff", "#000000"];
const BOX_COLORS = ["#333333", "#000000", "#ffffff", "#ffd400", "#35d6b0", "#ff5c8a", "#7c6cff", "#ff7a3d", "#4dabff"];

const ALIGNS: { id: SubtitleSettings["align"]; label: string }[] = [
  { id: "left", label: "⬅️ À gauche" },
  { id: "center", label: "↔️ Centré" },
  { id: "right", label: "➡️ À droite" },
];
const PLACES: { id: SubtitleSettings["place"]; label: string }[] = [
  { id: "top", label: "⬆️ En haut" },
  { id: "middle", label: "⏺ Au milieu" },
  { id: "bottom", label: "⬇️ En bas" },
];

const ANIMS: { id: SubtitleAnim; label: string }[] = [
  { id: "pop", label: "💥 Pop" },
  { id: "bounce", label: "🏀 Rebond" },
  { id: "slide", label: "⬆️ Glissé" },
  { id: "fade", label: "🌫️ Fondu" },
  { id: "shake", label: "😵 Secousse" },
  { id: "zoom", label: "🔍 Zoom" },
  { id: "none", label: "Aucune" },
];

// Animations de l'aperçu (proches de celles de la vidéo)
const KEYFRAMES = `
@keyframes sub-pop { 0% { transform: scale(0.55) } 60% { transform: scale(1.1) } 100% { transform: scale(1) } }
@keyframes sub-bounce { 0% { transform: scale(1) } 35% { transform: scale(1.22) } 70% { transform: scale(0.92) } 100% { transform: scale(1) } }
@keyframes sub-slide { from { transform: translateY(14px); opacity: 0 } to { transform: none; opacity: 1 } }
@keyframes sub-fade { from { opacity: 0 } to { opacity: 1 } }
@keyframes sub-shake { 0% { transform: rotate(5deg) } 25% { transform: rotate(-5deg) } 50% { transform: rotate(3deg) } 100% { transform: none } }
@keyframes sub-zoom { from { transform: scale(1.65); opacity: 0 } to { transform: none; opacity: 1 } }
`;

interface SubtitleStepProps {
  script: string;
  format: Format;
  subs: SubtitleSettings;
  setSubs: (subs: SubtitleSettings) => void;
}

function SubtitleStep({ script, format, subs, setSubs }: SubtitleStepProps) {
  const [active, setActive] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const allWords = script.trim() ? script.trim().split(/\s+/) : [];
  const words = (script.trim() || "Ton texte apparaîtra ici mot après mot").split(/\s+/).slice(0, 9);
  const flagsOf = (i: number) => subs.marks[i] ?? 0;

  function toggleMark(i: number, flag: number) {
    const marks = Array.from({ length: Math.max(subs.marks.length, i + 1) }, (_, k) => subs.marks[k] ?? 0);
    marks[i] ^= flag;
    setSubs({ ...subs, marks });
  }
  const set = <K extends keyof SubtitleSettings>(key: K, value: SubtitleSettings[K]) => setSubs({ ...subs, [key]: value });

  // Le mot « prononcé » avance tout seul dans l'aperçu
  useEffect(() => {
    const timer = window.setInterval(() => setActive((i) => (i + 1) % words.length), 420);
    return () => window.clearInterval(timer);
  }, [words.length]);

  // Mots visibles selon le style (CapCut : groupe de 3, Mot par mot : 1)
  const group = subs.style === "capcut" ? 3 : subs.style === "word" ? 1 : words.length;
  const first = Math.floor(active / group) * group;
  const shown = words.slice(first, first + group);

  const vertical = format === "9:16";
  const bold = subs.style === "capcut" || subs.style === "word";
  const base = (subs.style === "word" ? 30 : vertical ? 18 : 24) * (subs.size / 100);
  const colored = subs.style === "capcut" || subs.style === "karaoke";

  return (
    <section className="wizard-card">
      <style>{KEYFRAMES}</style>
      <header className="wizard-card-head">
        <span className="wizard-num">05</span>
        <div>
          <h2>Sous-titres</h2>
          <p>Ils sont créés automatiquement à partir de ta voix. Choisis leur style.</p>
        </div>
      </header>

      <Row label="✨ Modèles">
        <div style={chips}>
          {TEMPLATES.map((t) => (
            <button key={t.name} style={{ ...chip, ...template }} onClick={() => setSubs({ ...t.subs, marks: subs.marks, hooks: subs.hooks ?? [], introHook: subs.introHook ?? INTRO_HOOK_DEFAULT, align: subs.align, place: subs.place })}>
              {t.name}
            </button>
          ))}
        </div>
      </Row>

      <div style={{ ...grid, marginTop: 18 }}>
        {STYLES.map((item) => {
          const selected = subs.style === item.id;
          return (
            <button key={item.id} style={{ ...card, ...(selected ? cardOn : {}) }} aria-pressed={selected} onClick={() => set("style", item.id)}>
              <strong style={{ fontSize: 16 }}>{item.label}</strong>
              <small style={{ color: "#a5a8c0", fontSize: 12 }}>{item.hint}</small>
            </button>
          );
        })}
      </div>

      {subs.style !== "none" && (
        <div style={layout}>
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <Row label={`Taille · ${subs.size} %`}>
              <input type="range" min={60} max={160} step={5} value={subs.size} onChange={(e) => set("size", Number(e.target.value))} style={{ width: "100%" }} />
            </Row>

            <Row label="Police">
              <div style={chips}>
                {FONTS.map((font) => (
                  <button key={font} style={{ ...chip, fontFamily: font, ...(subs.font === font ? chipOn : {}) }} aria-pressed={subs.font === font} onClick={() => set("font", font)}>
                    {font}
                  </button>
                ))}
              </div>
            </Row>

            <Row label="Apparition">
              <div style={chips}>
                {ANIMS.map((a) => (
                  <button key={a.id} style={{ ...chip, ...(subs.anim === a.id ? chipOn : {}) }} aria-pressed={subs.anim === a.id} onClick={() => set("anim", a.id)}>
                    {a.label}
                  </button>
                ))}
              </div>
            </Row>

            <Row label="Couleur du texte">
              <Swatches colors={COLORS} value={subs.color} onPick={(c) => set("color", c)} />
            </Row>

            {colored && (
              <Row label="Couleur du mot actif">
                <Swatches colors={COLORS} value={subs.highlight} onPick={(c) => set("highlight", c)} />
              </Row>
            )}

            <Row label="Bulle derrière le texte">
              <div style={chips}>
                <button style={{ ...chip, ...(!subs.box ? chipOn : {}) }} aria-pressed={!subs.box} onClick={() => set("box", false)}>Sans bulle</button>
                <button style={{ ...chip, ...(subs.box ? chipOn : {}) }} aria-pressed={subs.box} onClick={() => set("box", true)}>Avec bulle</button>
              </div>
              {subs.box && (
                <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 12 }}>
                  <Swatches colors={BOX_COLORS} value={subs.boxColor} onPick={(c) => set("boxColor", c)} />
                  <label style={{ color: "#d8dbf0", fontSize: 14 }}>
                    Opacité · {subs.boxOpacity} %{subs.boxOpacity < 100 ? " (transparente)" : ""}
                    <input type="range" min={10} max={100} step={5} value={subs.boxOpacity} onChange={(e) => set("boxOpacity", Number(e.target.value))} style={{ width: "100%" }} />
                  </label>
                </div>
              )}
            </Row>

            <Row label="Position">
              <div style={chips}>
                {ALIGNS.map((a) => (
                  <button key={a.id} style={{ ...chip, ...((subs.align ?? "center") === a.id ? chipOn : {}) }} aria-pressed={(subs.align ?? "center") === a.id} onClick={() => set("align", a.id)}>
                    {a.label}
                  </button>
                ))}
              </div>
              <div style={{ ...chips, marginTop: 8 }}>
                {PLACES.map((p) => (
                  <button key={p.id} style={{ ...chip, ...((subs.place ?? "bottom") === p.id ? chipOn : {}) }} aria-pressed={(subs.place ?? "bottom") === p.id} onClick={() => set("place", p.id)}>
                    {p.label}
                  </button>
                ))}
              </div>
            </Row>

            <label style={{ display: "flex", gap: 8, alignItems: "center", color: "#d8dbf0" }}>
              <input type="checkbox" checked={subs.uppercase} onChange={(e) => set("uppercase", e.target.checked)} />
              En majuscules
            </label>
          </div>

          <div style={{ ...preview, width: vertical ? 250 : "100%", aspectRatio: vertical ? "9 / 16" : "16 / 9" }}>
            <p
              key={`${first}-${subs.anim}`}
              style={{
                ...caption,
                fontFamily: subs.font,
                color: subs.color,
                fontWeight: bold ? 900 : 600,
                fontSize: base,
                textTransform: subs.uppercase ? "uppercase" : "none",
                animation: subs.anim === "none" ? "none" : `sub-${subs.anim} 0.25s ease-out`,
                ...(subs.box ? { background: boxBackground(subs.boxColor, subs.boxOpacity), padding: "0.15em 0.3em", textShadow: "none" } : {}),
                textAlign: subs.align ?? "center",
                justifySelf: subs.align === "left" ? "start" : subs.align === "right" ? "end" : "center",
                alignSelf: subs.place === "top" ? "start" : subs.place === "middle" ? "center" : "end",
                margin: subs.place === "top" ? "22% 6% 0" : subs.place === "middle" ? "0 6%" : "0 6% 30%",
              }}
            >
              {shown.map((word, i) => {
                const on = first + i === active;
                const flags = flagsOf(first + i);
                const css: CSSProperties = { display: "inline-block", margin: "0 0.25em", transition: "color 0.12s, transform 0.12s", ...markCss(flags) };
                if (on && colored) css.color = subs.highlight;
                if (on && subs.style === "capcut") css.transform = "scale(1.15)";
                return (
                  <span key={first + i}>
                    <span style={css}>{word}</span>
                    {flags & 16 && i < shown.length - 1 ? <br /> : null}
                  </span>
                );
              })}
            </p>
          </div>
        </div>
      )}

      {subs.style !== "none" && allWords.length > 0 && (
        <div style={{ marginTop: 26 }}>
          <Row label="✍️ Mise en forme des mots">
            <p style={{ margin: "0 0 10px", color: "#a5a8c0", fontSize: 13 }}>
              Clique sur un mot, puis choisis G (gras), I (italique), S (souligné), B (barré) ou ↵ (retour à la ligne après ce mot).
            </p>
            {picked !== null && picked < allWords.length && (
              <div style={menu}>
                <span style={{ color: "#d8dbf0", fontSize: 14, marginRight: 6 }}>
                  Mot choisi : <strong style={markCss(flagsOf(picked))}>{allWords[picked]}</strong>
                </span>
                {MARK_BUTTONS.map((b) => (
                  <button
                    key={b.flag}
                    title={b.title}
                    aria-label={b.title}
                    aria-pressed={Boolean(flagsOf(picked) & b.flag)}
                    style={{ ...menuButton, ...b.css, ...(flagsOf(picked) & b.flag ? menuButtonOn : {}) }}
                    onClick={() => toggleMark(picked, b.flag)}
                  >
                    {b.label}
                  </button>
                ))}
                <button title="Fermer" aria-label="Fermer" style={menuButton} onClick={() => setPicked(null)}>
                  ✕
                </button>
              </div>
            )}
            <div style={wordsBox}>
              {allWords.map((word, i) => {
                const flags = flagsOf(i);
                return (
                  <button
                    key={i}
                    style={{ ...wordChip, ...markCss(flags), ...(picked === i ? wordChipOn : flags ? wordChipMarked : {}) }}
                    aria-pressed={picked === i}
                    onClick={() => setPicked(picked === i ? null : i)}
                  >
                    {word}
                    {flags & 16 ? " ↵" : ""}
                  </button>
                );
              })}
            </div>
            {subs.marks.some(Boolean) && (
              <button style={{ ...chip, marginTop: 10 }} onClick={() => setSubs({ ...subs, marks: [] })}>
                Effacer toute la mise en forme
              </button>
            )}
            <p style={{ margin: "10px 0 0", color: "#8a8da5", fontSize: 12 }}>
              Si tu modifies ton texte après coup, vérifie que la mise en forme est toujours sur les bons mots.
            </p>
          </Row>
        </div>
      )}
      <IntroHook value={subs.introHook ?? INTRO_HOOK_DEFAULT} onChange={(introHook) => setSubs({ ...subs, introHook })} script={script} />

      {allWords.length > 0 && (
        <SubtitleHooks
          words={allWords}
          format={format}
          color={subs.highlight}
          font={subs.font}
          hooks={subs.hooks ?? []}
          setHooks={(hooks) => setSubs({ ...subs, hooks })}
        />
      )}
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p style={{ margin: "0 0 8px", color: "#d8dbf0", fontWeight: 600, fontSize: 14 }}>{label}</p>
      {children}
    </div>
  );
}

function Swatches({ colors, value, onPick }: { colors: string[]; value: string; onPick: (color: string) => void }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      {colors.map((c) => (
        <button
          key={c}
          aria-label={`Couleur ${c}`}
          aria-pressed={value === c}
          onClick={() => onPick(c)}
          style={{
            width: 30, height: 30, borderRadius: "50%", background: c, cursor: "pointer",
            border: value === c ? "3px solid #fff" : "2px solid rgba(255,255,255,0.25)",
            boxShadow: value === c ? "0 0 0 3px rgba(139,108,247,0.6)" : "none",
          }}
        />
      ))}
    </div>
  );
}

// Couleur de la bulle avec sa transparence
function boxBackground(hex: string, opacity: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${opacity / 100})`;
}

const wordsBox: CSSProperties = {
  display: "flex", flexWrap: "wrap", gap: 6, maxHeight: 260, overflowY: "auto", padding: 12,
  background: "rgba(10,12,26,0.55)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 14,
};
const wordChip: CSSProperties = {
  padding: "5px 9px", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)",
  borderRadius: 8, color: "#e5e7f5", fontSize: 14, cursor: "pointer",
};
const wordChipMarked: CSSProperties = { borderColor: "rgba(53,214,176,0.7)", background: "rgba(53,214,176,0.1)" };
const wordChipOn: CSSProperties = { borderColor: "rgba(160,135,255,0.95)", background: "rgba(118,90,240,0.3)" };
const menu: CSSProperties = {
  display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, marginBottom: 10, padding: "8px 10px",
  background: "#1b1e33", border: "1px solid rgba(160,135,255,0.6)", borderRadius: 12,
};
const menuButton: CSSProperties = {
  width: 32, height: 32, background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)",
  borderRadius: 7, color: "#fff", fontSize: 15, cursor: "pointer",
};
const menuButtonOn: CSSProperties = { background: "rgba(118,90,240,0.55)", borderColor: "rgba(160,135,255,0.95)" };
const template: CSSProperties = { borderColor: "rgba(53,214,176,0.5)", color: "#d8fff2" };
const grid: CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 };
const card: CSSProperties = {
  display: "flex", flexDirection: "column", gap: 6, alignItems: "center", textAlign: "center",
  padding: "16px 12px", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.12)",
  borderRadius: 16, color: "#fff", cursor: "pointer", font: "inherit",
};
const cardOn: CSSProperties = {
  background: "linear-gradient(150deg, rgba(118,90,240,0.32), rgba(60,80,200,0.12))",
  borderColor: "rgba(160,135,255,0.95)", boxShadow: "0 0 0 1px rgba(160,135,255,0.35)",
};
const layout: CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 28, marginTop: 24, alignItems: "start" };
const chips: CSSProperties = { display: "flex", flexWrap: "wrap", gap: 8 };
const chip: CSSProperties = {
  padding: "8px 14px", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.12)",
  borderRadius: 999, color: "#d8dbf0", fontSize: 14, cursor: "pointer",
};
const chipOn: CSSProperties = { background: "rgba(118,90,240,0.3)", borderColor: "rgba(160,135,255,0.95)", color: "#fff" };
const preview: CSSProperties = {
  display: "grid", placeItems: "end center", margin: "0 auto", maxWidth: "100%",
  background: "radial-gradient(circle at 70% 75%, rgba(139,108,247,0.22), transparent 55%), linear-gradient(160deg, #191c2c, #0a0b14)",
  border: "1px solid rgba(255,255,255,0.08)", borderRadius: 18,
};
const caption: CSSProperties = {
  maxWidth: "88%", margin: "0 0 30%", textAlign: "center", lineHeight: 1.3,
  textShadow: "0 0 4px #000, 0 2px 8px rgba(0,0,0,0.8)",
};

export default SubtitleStep;