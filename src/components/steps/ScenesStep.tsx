import { useEffect, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import type { Format, MediaItem } from "../../types";

// Étape « Scènes » de Texte → Vidéo : Accroche, Développement, Mise en valeur, Vidéo principale
export type SceneStyle = "burst" | "slideshow" | "slowzoom";
export interface Scene { on: boolean; seconds: number; style: SceneStyle }

export interface ScenePlan {
  hook: Scene;
  develop: Scene;
  highlight: Scene;
  main: "cinematic" | "rhythm" | "fixed" | "cinematic2" | "rhythm2" | "fixed2";
  transition: "cut" | "fade" | "flash";
  speed: "slow" | "normal" | "fast";
  shuffle: boolean;
  loop: boolean;
  outro: boolean;
  hookText: string;
  start: number; // image qui ouvre la vidéo
  beatSync: boolean; // coupes calées sur le beat de la musique
}

export const PLAN_DEFAULTS: ScenePlan = {
  hook: { on: true, seconds: 2.5, style: "burst" },
  develop: { on: false, seconds: 3, style: "slideshow" },
  highlight: { on: false, seconds: 3, style: "slowzoom" },
  main: "cinematic",
  transition: "cut",
  speed: "normal",
  shuffle: false,
  loop: false,
  outro: true,
  hookText: "",
  start: 0,
  beatSync: true,
};

// Modèles : un clic règle toutes les scènes
const PRESETS: { name: string; plan: Partial<ScenePlan> }[] = [
  {
    name: "🔥 TikTok viral",
    plan: { hook: { on: true, seconds: 2, style: "burst" }, develop: { on: true, seconds: 3, style: "slideshow" }, highlight: { on: false, seconds: 3, style: "slowzoom" }, main: "rhythm", transition: "flash", speed: "fast", outro: false, hookText: "Attends la fin" },
  },
  {
    name: "🎬 Documentaire",
    plan: { hook: { on: false, seconds: 2, style: "burst" }, develop: { on: false, seconds: 3, style: "slideshow" }, highlight: { on: true, seconds: 4, style: "slowzoom" }, main: "cinematic", transition: "fade", speed: "slow", outro: true, hookText: "" },
  },
  {
    name: "😌 Calme",
    plan: { hook: { on: false, seconds: 2, style: "burst" }, develop: { on: false, seconds: 3, style: "slideshow" }, highlight: { on: false, seconds: 3, style: "slowzoom" }, main: "cinematic", transition: "fade", speed: "slow", outro: true, hookText: "" },
  },
  {
    name: "📸 Diaporama simple",
    plan: { hook: { on: false, seconds: 2, style: "burst" }, develop: { on: false, seconds: 3, style: "slideshow" }, highlight: { on: false, seconds: 3, style: "slowzoom" }, main: "fixed", transition: "cut", outro: false, hookText: "" },
  },
];

const HOOK_IDEAS = ["Attends la fin", "Tu ne vas pas le croire", "Personne ne le sait", "Regarde bien", "C'est incroyable"];

const TABS = [
  { key: "hook", title: "Accroche", text: "Capte l'attention dès les premières secondes. On te conseille vivement d'activer cette scène pour donner envie de regarder la suite." },
  { key: "develop", title: "Développement", text: "Maintiens l'intérêt avec une courte séquence après l'accroche." },
  { key: "highlight", title: "Mise en valeur", text: "Souligne un moment fort avant de lancer la vidéo principale." },
  { key: "main", title: "Vidéo principale", text: "Le style choisi remplit le temps restant de narration." },
] as const;

const STYLE_INFO: Record<SceneStyle, { label: string; hint: string }> = {
  burst: { label: "Rafale d'images", hint: "Tes images défilent très vite avec un effet « punch »." },
  slideshow: { label: "Diaporama rythmé", hint: "Une image toutes les secondes avec un léger zoom." },
  slowzoom: { label: "Zoom lent", hint: "Une seule image qui s'approche doucement." },
};

const SCENE_STYLES: Record<"hook" | "develop" | "highlight", SceneStyle[]> = {
  hook: ["burst", "slideshow"],
  develop: ["slideshow", "burst"],
  highlight: ["slowzoom", "slideshow"],
};

const MAIN_STYLES = [
  { id: "cinematic", label: "Cinématique", text: "Mouvements doux et plans plus longs. Idéal pour le storytelling et les documentaires.", tag: "Conseillé" },
  { id: "rhythm", label: "Rythmé", text: "Zooms et changements rapides. Idéal pour maximiser le rythme et la rétention.", tag: "Dynamique" },
  { id: "fixed", label: "Fixe", text: "Chaque image reste fixe puis la suivante prend le relais. Les images tournent en boucle.", tag: "Simple" },
  { id: "cinematic2", label: "Épique", text: "Mouvements très fluides en diagonale, montée de caméra, bandes cinéma et fondus. Rendu film.", tag: "Nouveau" },
  { id: "rhythm2", label: "Impact", text: "Un coup par temps : punch à gauche, à droite, secousse et plongée avec flash. Parfait avec le beat.", tag: "Nouveau" },
  { id: "fixed2", label: "Pulse", text: "Chaque image arrive avec un petit impact lumineux puis respire à peine. Simple mais vivant.", tag: "Nouveau" },
] as const;

// Animations des aperçus
const KEYFRAMES = `
@keyframes sc-zoomin { from { transform: scale(1) } to { transform: scale(1.15) } }
@keyframes sc-zoomout { from { transform: scale(1.12) } to { transform: scale(1) } }
@keyframes sc-pan { from { transform: scale(1.15) translateX(-5%) } to { transform: scale(1.15) translateX(5%) } }
@keyframes sc-punch { 0% { transform: scale(1.25) } 40% { transform: scale(1) } 100% { transform: scale(1) } }
@keyframes sc-flash { from { opacity: 0.9 } to { opacity: 0 } }
@keyframes sc-fade { from { opacity: 1 } to { opacity: 0 } }
@keyframes sc-film { from { transform: translateX(0) } to { transform: translateX(-28px) } }
@keyframes sc-skip { 0%, 100% { transform: scale(1) } 50% { transform: scale(1.12) } }
@keyframes sc-ring { from { transform: scale(1); opacity: 0.6 } to { transform: scale(1.8); opacity: 0 } }
`;

interface ScenesStepProps {
  plan: ScenePlan;
  setPlan: (plan: ScenePlan) => void;
  media: MediaItem[];
  format: Format;
  script: string;
  rate: number;
  narrated: boolean;
}

function ScenesStep({ plan, setPlan, media, format, script, rate, narrated }: ScenesStepProps) {
  const [tab, setTab] = useState(0);
  const [demo, setDemo] = useState(true);
  const images = media.filter((m) => m.kind === "image");
  const set = <K extends keyof ScenePlan>(key: K, value: ScenePlan[K]) => setPlan({ ...plan, [key]: value });
  const setScene = (key: "hook" | "develop" | "highlight", value: Partial<Scene>) => setPlan({ ...plan, [key]: { ...plan[key], ...value } });

  // Durée estimée de la vidéo : environ 150 mots par minute
  const words = narrated ? script.trim().split(/\s+/).filter(Boolean).length : 0;
  const total = narrated ? Math.max(3, (words / 150) * 60 / rate + 1) : 30;
  const pre = (["hook", "develop", "highlight"] as const).reduce((sum, k) => sum + (plan[k].on ? plan[k].seconds : 0), 0);
  const main = Math.max(0, total - pre);

  const current = TABS[tab];
  const vertical = format === "9:16";

  return (
    <section className="wizard-card">
      <style>{KEYFRAMES}</style>
      <header className="wizard-card-head">
        <span className="wizard-num">08</span>
        <div>
          <h2>Scènes</h2>
          <p>Capte l'attention dès l'ouverture et donne envie de regarder jusqu'au bout.</p>
        </div>
      </header>

      {/* Modèles de scènes */}
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 16 }}>
        <span style={{ color: "#d8dbf0", fontWeight: 600, fontSize: 14, marginRight: 4 }}>✨ Modèles</span>
        {PRESETS.map((p) => (
          <button key={p.name} style={{ ...chip, borderColor: "rgba(53,214,176,0.5)", color: "#d8fff2" }} onClick={() => setPlan({ ...plan, ...p.plan })}>
            {p.name}
          </button>
        ))}
      </div>

      {/* Onglets */}
      <div style={tabs}>
        {TABS.map((t, i) => {
          const off = t.key !== "main" && !plan[t.key].on;
          return (
            <button key={t.key} style={{ ...tabButton, ...(tab === i ? tabOn : {}) }} aria-pressed={tab === i} onClick={() => setTab(i)}>
              <span style={{ ...tabNum, ...(tab === i ? { background: "#8b6cf7", color: "#fff" } : {}) }}>{i + 1}</span>
              <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 3, minWidth: 0, textAlign: "left" }}>
                <span style={{ opacity: off ? 0.6 : 1 }}>{t.title}</span>
                {off && <small style={offTag}>Désactivée</small>}
              </span>
            </button>
          );
        })}
      </div>
      <p style={{ margin: "12px 0", color: "#a5a8c0", fontSize: 13, fontWeight: 600 }}>Scène {tab + 1} / 4</p>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 4 }}>
        <span style={{ color: "#a5a8c0", fontSize: 13 }}>Aperçu :</span>
        <button style={{ ...chip, ...(demo ? chipOn : {}) }} aria-pressed={demo} onClick={() => setDemo(true)}>🎞️ Exemple animé</button>
        <button style={{ ...chip, ...(!demo ? chipOn : {}), ...(images.length ? {} : { opacity: 0.5, cursor: "not-allowed" }) }} aria-pressed={!demo} disabled={!images.length} onClick={() => setDemo(false)}>
          🖼️ Avec mes images
        </button>
      </div>

      <div style={panel}>
        <div style={{ display: "flex", gap: 12, marginBottom: 14 }}>
          <span style={{ ...tabNum, width: 30, height: 30 }}>{tab + 1}</span>
          <div>
            <strong style={{ fontSize: 17 }}>{current.title}</strong>
            <small style={small}>{current.text}</small>
          </div>
        </div>

        {current.key !== "main" ? (
          <>
            <div style={box}>
              <div style={{ flex: 1 }}>
                <span>Durée totale de la scène {current.title} · {plan[current.key].seconds.toFixed(1)} s</span>
                <input type="range" min={1} max={10} step={0.5} value={plan[current.key].seconds} onChange={(e) => setScene(current.key, { seconds: Number(e.target.value), on: true })} style={{ width: "100%", marginTop: 12 }} />
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "center" }}>
                <small style={{ color: "#a5a8c0" }}>Secondes</small>
                <div style={stepper}>
                  <button style={stepperButton} aria-label="Moins" onClick={() => setScene(current.key, { seconds: Math.max(1, plan[current.key].seconds - 0.5), on: true })}>−</button>
                  <b style={{ minWidth: 40, textAlign: "center" }}>{plan[current.key].seconds.toFixed(1)}</b>
                  <button style={stepperButton} aria-label="Plus" onClick={() => setScene(current.key, { seconds: Math.min(10, plan[current.key].seconds + 0.5), on: true })}>+</button>
                </div>
              </div>
            </div>

            <label style={toggleRow}>
              <input type="checkbox" checked={plan[current.key].on} onChange={(e) => setScene(current.key, { on: e.target.checked })} />
              Activer la scène {current.title}
            </label>

            <div style={grid3}>
              {SCENE_STYLES[current.key].map((st) => {
                const selected = plan[current.key].on && plan[current.key].style === st;
                return (
                  <button key={st} style={{ ...styleCard, ...(selected ? cardOn : {}) }} aria-pressed={selected} onClick={() => setScene(current.key, { style: st, on: true })}>
                    <Preview demo={demo || images.length === 0} images={images} kind={st} vertical={vertical} transition={plan.transition} />
                    <span style={styleLabel}>{STYLE_INFO[st].label}</span>
                    <small style={{ ...small, padding: "0 12px 12px" }}>{STYLE_INFO[st].hint}</small>
                  </button>
                );
              })}
              <button style={{ ...styleCard, ...(!plan[current.key].on ? cardOnGreen : {}) }} aria-pressed={!plan[current.key].on} onClick={() => setScene(current.key, { on: false })}>
                <NoScene vertical={vertical} />
                <span style={styleLabel}>Pas de scène {current.title}</span>
                <small style={{ ...small, padding: "0 12px 12px" }}>Continuer sans cette scène : on passe directement à la suite.</small>
              </button>
            </div>

            {current.key === "hook" && plan.hook.on && (
              <div style={{ marginTop: 16 }}>
                <span style={{ color: "#d8dbf0", fontWeight: 600, fontSize: 14 }}>Texte d'accroche à l'écran (facultatif)</span>
                <input
                  type="text"
                  maxLength={60}
                  value={plan.hookText}
                  placeholder="Ex : Attends la fin"
                  onChange={(e) => set("hookText", e.target.value)}
                  style={textInput}
                />
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                  {HOOK_IDEAS.map((idea) => (
                    <button key={idea} style={{ ...chip, fontSize: 12.5, padding: "5px 11px" }} onClick={() => set("hookText", idea)}>
                      {idea}
                    </button>
                  ))}
                </div>
                <small style={small}>Il s'affiche en grand pendant l'accroche. Les émojis ne sont pas affichés dans la vidéo.</small>
              </div>
            )}
          </>
        ) : (
          <>
            <div style={box}>
              <span style={{ flex: 1 }}>Durée totale de la scène Vidéo principale</span>
              <span style={{ color: "#d8dbf0", maxWidth: 260 }}>Automatique : le temps restant de narration après les scènes activées (≈ {main.toFixed(1)} s).</span>
            </div>
            <div style={grid3}>
              {MAIN_STYLES.map((m) => {
                const selected = plan.main === m.id;
                return (
                  <button key={m.id} style={{ ...styleCard, ...(selected ? cardOnGreen : {}) }} aria-pressed={selected} onClick={() => set("main", m.id)}>
                    <Preview demo={demo || images.length === 0} images={images} kind={m.id} vertical={vertical} transition={plan.transition} />
                    <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 12px 0" }}>
                      <strong style={{ fontSize: 16 }}>{m.label}</strong>
                      <em style={tag}>{m.tag}</em>
                    </span>
                    <small style={{ ...small, padding: "0 12px 12px" }}>{m.text}</small>
                  </button>
                );
              })}
            </div>
            {plan.main !== "fixed" && (
              <div style={{ marginTop: 14 }}>
                <span style={{ color: "#d8dbf0", fontWeight: 600, fontSize: 14 }}>Vitesse des mouvements</span>
                <Chips options={[["slow", "🐢 Lente"], ["normal", "Normale"], ["fast", "⚡ Rapide"]]} value={plan.speed} onPick={(v) => set("speed", v as ScenePlan["speed"])} />
              </div>
            )}
          </>
        )}

        <div style={{ display: "flex", gap: 10, marginTop: 18, paddingTop: 16, borderTop: "1px solid rgba(255,255,255,0.08)" }}>
          <button style={navButton} disabled={tab === 0} onClick={() => setTab(tab - 1)}>← Scène précédente</button>
          <button style={{ ...navButton, ...navMain }} disabled={tab === 3} onClick={() => setTab(tab + 1)}>Scène suivante →</button>
        </div>
      </div>

      {/* Frise des scènes */}
      <div style={panel}>
        <strong>🕒 Frise de ta vidéo</strong>
        <small style={small}>Durée estimée : {total.toFixed(1)} s{narrated ? " (calculée à partir de ton texte)" : " (vidéo sans voix)"}</small>
        <div style={timeline}>
          {(["hook", "develop", "highlight"] as const).map((k, i) =>
            plan[k].on ? (
              <span key={k} style={{ ...segment, flex: plan[k].seconds, background: ["#ff5c8a", "#ff7a3d", "#ffd400"][i] }} title={`${TABS[i].title} · ${plan[k].seconds} s`}>
                {TABS[i].title}
              </span>
            ) : null
          )}
          <span style={{ ...segment, flex: Math.max(main, 0.01), background: "linear-gradient(90deg, #35d6b0, #7c6cff)" }}>Vidéo principale</span>
        </div>
        {pre >= total - 1 && <p style={{ ...small, color: "#ffd29a" }}>Tes scènes d'ouverture sont plus longues que la vidéo : raccourcis-les ou désactives-en une.</p>}
      </div>

      {/* Options de montage */}
      <div style={panel}>
        <strong>🎛️ Options de montage</strong>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 18, marginTop: 12 }}>
          <div>
            <span style={label}>Transition entre les images</span>
            <Chips options={[["cut", "✂️ Coupe nette"], ["fade", "🌫️ Fondu"], ["flash", "⚡ Flash blanc"]]} value={plan.transition} onPick={(v) => set("transition", v as ScenePlan["transition"])} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <Toggle checked={plan.shuffle} onChange={(v) => set("shuffle", v)} label="🔀 Mélanger l'ordre des images" />
            <Toggle checked={plan.loop} onChange={(v) => set("loop", v)} label="🔁 Boucle parfaite (finir sur la première image)" />
            <Toggle checked={plan.outro} onChange={(v) => set("outro", v)} label="🌑 Fondu au noir à la fin" />
            <Toggle checked={plan.beatSync} onChange={(v) => set("beatSync", v)} label="🥁 Changer d'image sur le beat de la musique" />
          </div>
        </div>
        {images.length > 1 && (
          <div style={{ marginTop: 16 }}>
            <span style={label}>Image de départ</span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {images.map((m, i) => (
                <button key={m.id} style={{ ...startThumb, ...(plan.start === i ? { borderColor: "#35d6b0", opacity: 1 } : {}) }} aria-pressed={plan.start === i} aria-label={`Commencer par l'image ${i + 1}`} onClick={() => set("start", i)}>
                  <img src={m.url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

// Petit aperçu animé avec tes propres images
function Preview({ demo, images, kind, vertical, transition }: { demo: boolean; images: MediaItem[]; kind: string; vertical: boolean; transition: ScenePlan["transition"] }) {
  const [i, setI] = useState(0);
  const every = kind === "burst" ? 400 : kind === "slideshow" ? 900 : kind === "rhythm" ? 700 : kind === "fixed" ? 1500 : kind === "cinematic" ? 2500 : kind === "rhythm2" ? 500 : kind === "fixed2" ? 1500 : 3000;
  useEffect(() => {
    if (images.length < 2 || kind === "slowzoom") return;
    const timer = window.setInterval(() => setI((n) => (n + 1) % (images.length * 2)), every);
    return () => window.clearInterval(timer);
  }, [images.length, every, kind]);
  const animation =
    kind === "burst" ? "sc-punch 0.4s ease-out"
    : kind === "slideshow" ? `sc-zoomin ${every}ms linear`
    : kind === "slowzoom" ? "sc-zoomin 4s ease-in-out infinite alternate"
    : kind === "cinematic" ? `sc-zoomout ${every}ms linear`
    : kind === "cinematic2" ? `sc-zoomin ${every}ms ease-in-out`
    : kind === "rhythm2" ? "sc-punch 0.35s ease-out"
    : kind === "fixed2" ? "sc-punch 0.25s ease-out"
    : "none";
  // Rythmé : deux cadrages différents de chaque image (large puis serré)
  const image = images[(kind === "rhythm" ? Math.floor(i / 2) : i) % Math.max(1, images.length)];
  const framing = kind === "rhythm" ? (i % 2 ? "scale(1.6) translateX(-8%)" : "scale(1.25) translateX(8%)") : undefined;
  return (
    <span style={{ ...previewFrame, aspectRatio: vertical ? "16 / 11" : "16 / 9" }}>
      {demo ? (
        <img src={`${import.meta.env.BASE_URL}scenes/${kind}.gif`} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      ) : image ? (
        <img key={`${image.id}-${i}`} src={image.url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", animation, transform: framing }} />
      ) : (
        <span style={{ color: "#8a8da5", fontSize: 12, margin: "auto" }}>Ajoute des images pour voir l'aperçu</span>
      )}
      {!demo && image && transition !== "cut" && kind !== "slowzoom" && (
        <span key={`t-${i}`} style={{ position: "absolute", inset: 0, background: transition === "flash" ? "#fff" : "#000", animation: `${transition === "flash" ? "sc-flash 0.15s" : "sc-fade 0.3s"} ease-out forwards`, pointerEvents: "none" }} />
      )}
    </span>
  );
}

function NoScene({ vertical }: { vertical: boolean }) {
  const center: CSSProperties = { transformBox: "fill-box", transformOrigin: "center" };
  return (
    <span style={{ ...previewFrame, aspectRatio: vertical ? "16 / 11" : "16 / 9", background: "radial-gradient(circle at 50% 50%, #1b2142, #05060c 75%)" }}>
      <svg viewBox="0 0 160 110" preserveAspectRatio="xMidYMid slice" style={{ width: "100%", height: "100%" }} aria-hidden="true">
        <g style={{ animation: "sc-film 1.4s linear infinite" }}>
          <rect x="-40" y="31" width="270" height="48" fill="#0a0d1b" stroke="#ffffff1f" />
          {Array.from({ length: 10 }, (_, i) => (
            <g key={i} opacity={0.9}>
              <rect x={-36 + i * 28} y="35" width="6" height="4" rx="1" fill="#ffffff3a" />
              <rect x={-36 + i * 28} y="71" width="6" height="4" rx="1" fill="#ffffff3a" />
              <rect x={-38 + i * 28} y="43" width="24" height="24" rx="2" fill="#ffffff10" stroke="#ffffff18" />
            </g>
          ))}
        </g>
        <circle cx="80" cy="55" r="20" fill="none" stroke="#35d6b0" strokeWidth="2" style={{ ...center, animation: "sc-ring 1.4s ease-out infinite" }} />
        <g style={{ ...center, animation: "sc-skip 1.4s ease-in-out infinite" }}>
          <circle cx="80" cy="55" r="20" fill="#35d6b0" />
          <path d="M70 46 L80 55 L70 64 Z M79 46 L89 55 L79 64 Z" fill="#0b0d18" />
          <rect x="89" y="46" width="3.5" height="18" rx="1" fill="#0b0d18" />
        </g>
      </svg>
    </span>
  );
}

function Chips({ options, value, onPick }: { options: string[][]; value: string; onPick: (v: string) => void }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
      {options.map(([id, text]) => (
        <button key={id} style={{ ...chip, ...(value === id ? chipOn : {}) }} aria-pressed={value === id} onClick={() => onPick(id)}>
          {text}
        </button>
      ))}
    </div>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode }) {
  return (
    <label style={{ display: "flex", gap: 8, alignItems: "center", color: "#d8dbf0", fontSize: 14, cursor: "pointer" }}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

/* ---------- Styles ---------- */

const small: CSSProperties = { display: "block", marginTop: 4, color: "#a5a8c0", fontSize: 12.5 };
const label: CSSProperties = { color: "#d8dbf0", fontWeight: 600, fontSize: 14 };
const panel: CSSProperties = {
  marginTop: 16, padding: 18, background: "rgba(10,12,26,0.55)",
  border: "1px solid rgba(139,108,247,0.25)", borderRadius: 16, color: "#fff",
};
const tabs: CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 };
const tabButton: CSSProperties = {
  display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", font: "inherit", fontWeight: 700, fontSize: 14,
  color: "#fff", cursor: "pointer", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 12,
};
const tabOn: CSSProperties = { background: "linear-gradient(150deg, rgba(118,90,240,0.32), rgba(60,80,200,0.12))", borderColor: "rgba(160,135,255,0.95)" };
const offTag: CSSProperties = {
  padding: "1px 7px", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)",
  borderRadius: 999, color: "#8a8da5", fontSize: 10, fontWeight: 600, whiteSpace: "nowrap",
};
const tabNum: CSSProperties = {
  display: "grid", width: 24, height: 24, flex: "none", placeItems: "center", borderRadius: "50%",
  background: "rgba(255,255,255,0.08)", color: "#cbb9ff", fontSize: 12, fontWeight: 700,
};
const box: CSSProperties = {
  display: "flex", flexWrap: "wrap", alignItems: "center", gap: 18, padding: 16,
  background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 14,
};
const stepper: CSSProperties = { display: "flex", alignItems: "center", gap: 6, padding: 4, border: "1px solid rgba(53,214,176,0.4)", borderRadius: 12 };
const stepperButton: CSSProperties = { width: 34, height: 34, background: "rgba(255,255,255,0.06)", border: "none", borderRadius: 8, color: "#fff", fontSize: 18, cursor: "pointer" };
const toggleRow: CSSProperties = {
  display: "flex", gap: 10, alignItems: "center", margin: "16px 0", padding: "12px 14px", color: "#d8dbf0", fontWeight: 600, fontSize: 14,
  background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 999, cursor: "pointer",
};
const grid3: CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 };
const styleCard: CSSProperties = {
  position: "relative", display: "flex", flexDirection: "column", overflow: "hidden", padding: 0, textAlign: "left",
  font: "inherit", color: "#fff", cursor: "pointer", background: "rgba(255,255,255,0.03)",
  border: "1px solid rgba(255,255,255,0.12)", borderRadius: 16,
};
const cardOn: CSSProperties = { borderColor: "rgba(160,135,255,0.95)", boxShadow: "0 0 0 1px rgba(160,135,255,0.4)" };
const cardOnGreen: CSSProperties = { borderColor: "#35d6b0", boxShadow: "0 0 0 1px rgba(53,214,176,0.5)" };
const styleLabel: CSSProperties = {
  alignSelf: "flex-start", margin: "10px 12px 0", padding: "4px 10px", background: "rgba(0,0,0,0.6)",
  border: "1px solid rgba(255,255,255,0.2)", borderRadius: 8, fontSize: 13, fontWeight: 700,
};
const previewFrame: CSSProperties = { position: "relative", display: "flex", width: "100%", overflow: "hidden", background: "#05060c" };
const tag: CSSProperties = { padding: "2px 8px", border: "1px solid rgba(255,255,255,0.2)", borderRadius: 999, fontSize: 11, fontStyle: "normal", color: "#cbb9ff" };
const chip: CSSProperties = {
  padding: "7px 14px", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.12)",
  borderRadius: 999, color: "#d8dbf0", fontSize: 13.5, cursor: "pointer",
};
const chipOn: CSSProperties = { background: "rgba(118,90,240,0.3)", borderColor: "rgba(160,135,255,0.95)", color: "#fff" };
const textInput: CSSProperties = {
  display: "block", width: "100%", marginTop: 8, padding: "11px 14px", font: "inherit", color: "#fff",
  background: "#0d1020", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 12,
};
const navButton: CSSProperties = {
  padding: "14px 20px", font: "inherit", fontWeight: 700, color: "#fff", cursor: "pointer",
  background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 12,
};
const navMain: CSSProperties = { flex: 1, background: "linear-gradient(135deg, #7c5cf5, #5b7bf0)", border: "none" };
const timeline: CSSProperties = { display: "flex", gap: 3, height: 34, marginTop: 12, overflow: "hidden", borderRadius: 10 };
const segment: CSSProperties = {
  display: "flex", alignItems: "center", justifyContent: "center", minWidth: 0, overflow: "hidden", whiteSpace: "nowrap",
  color: "#0b0d18", fontSize: 12, fontWeight: 800, padding: "0 6px",
};
const startThumb: CSSProperties = {
  width: 60, height: 60, padding: 0, overflow: "hidden", borderRadius: 10, cursor: "pointer", opacity: 0.6,
  border: "2px solid transparent", background: "#000",
};

export default ScenesStep;