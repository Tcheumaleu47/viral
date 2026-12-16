import type { CSSProperties, ReactNode } from "react";

// Illustrations de l'étape « Type » : deux petits écrans (avant → après) dessinés en code.
// Les écrans « vidéo » jouent les aperçus créés par creer-apercus.sh et creer-formats.sh (tes images).

const base = import.meta.env.BASE_URL;
const gif = (name: string) => `${base}scenes/${name}.gif`;

const KEYFRAMES = `
@keyframes ti-wave { 0%, 100% { transform: scaleY(0.35) } 50% { transform: scaleY(1) } }
@keyframes ti-type { from { width: 0 } to { width: 100% } }
@keyframes ti-blink { 50% { opacity: 0 } }
@keyframes ti-play { from { left: 4% } to { left: 92% } }
@keyframes ti-pop { 0% { transform: scale(0.6); opacity: 0 } 100% { transform: none; opacity: 1 } }
@keyframes ti-draw { from { stroke-dashoffset: 300 } to { stroke-dashoffset: 0 } }
@keyframes ti-word { 0%, 30% { color: #fff } 31%, 60% { color: #ffd400 } 61%, 100% { color: #fff } }
`;

function TypeIllus({ title }: { title: string }) {
  const t = title.toLowerCase();
  const [left, right] =
    t.includes("récit") ? [<Gallery key="l" />, <Phone key="r" src={gif("rhythm")} caption="IL TRAVERSA LES ALPES" />]
    : t.includes("texte") ? [<Editor key="l" />, <Player key="r" src={gif("cinematic")} />]
    : t.includes("shorts") ? [<LongVideo key="l" />, <TwoPhones key="r" />]
    : t.includes("conversation") ? [<Chat key="l" />, <Tablet key="r" src={gif("slowzoom")} caption="Tu as vu l'histoire ?" />]
    : t.includes("audio") ? [<Mic key="l" />, <Player key="r" src={gif("slideshow")} />]
    : t.includes("sous-titres") ? [<Phone key="l" src={gif("fixed")} />, <Phone key="r" src={gif("fixed")} caption="LE MYSTÈRE RESTE ENTIER" karaoke />]
    : [<Sketch key="l" />, <Cartoon key="r" />];
  return (
    <div style={row} aria-hidden="true">
      <style>{KEYFRAMES}</style>
      <Tile>{left}</Tile>
      <span style={arrow}>→</span>
      <Tile>{right}</Tile>
    </div>
  );
}

/* ---------- Cadres ---------- */

function Tile({ children }: { children: ReactNode }) {
  return <span style={tile}>{children}</span>;
}

function Screen({ src, style }: { src: string; style?: CSSProperties }) {
  return <img src={src} alt="" style={{ display: "block", width: "100%", height: "100%", objectFit: "cover", ...style }} />;
}

/* ---------- Écrans ---------- */

// Éditeur de texte : barre latérale + script qui s'écrit
function Editor() {
  return (
    <span style={{ ...device, width: "88%", height: "74%", display: "flex", background: "#f7f7fb" }}>
      <span style={{ width: 12, background: "#e8e8f2", display: "flex", flexDirection: "column", gap: 4, padding: "6px 3px" }}>
        {[0, 1, 2, 3].map((i) => <i key={i} style={{ height: 6, borderRadius: 2, background: i === 0 ? "#8b6cf7" : "#c9c9d8" }} />)}
      </span>
      <span style={{ flex: 1, padding: "6px 7px", textAlign: "left" }}>
        <b style={{ display: "block", fontSize: 7, color: "#1b1d2e", marginBottom: 4 }}>Texte de script</b>
        {["Personne ne sait comment", "il a traversé les Alpes.", "Son armée marchait", "des jours dans la neige…"].map((line, i) => (
          <span key={i} style={{ display: "block", overflow: "hidden", whiteSpace: "nowrap", fontSize: 5.5, lineHeight: "9px", color: "#4b4f66", animation: `ti-type 1.2s ${i * 0.6}s steps(24) both` }}>
            {line}
          </span>
        ))}
        <i style={{ display: "inline-block", width: 1, height: 7, background: "#8b6cf7", animation: "ti-blink 1s steps(1) infinite" }} />
      </span>
    </span>
  );
}

// Lecteur vidéo avec barre de lecture et timeline colorée
function Player({ src }: { src: string }) {
  return (
    <span style={{ ...device, width: "90%", height: "76%", display: "flex", flexDirection: "column", background: "#0b0d18" }}>
      <span style={{ position: "relative", flex: 1, overflow: "hidden" }}>
        <Screen src={src} />
        <span style={playBtn}>▶</span>
      </span>
      <span style={{ position: "relative", height: 4, background: "#2a2f45" }}>
        <i style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: "45%", background: "#8b6cf7" }} />
      </span>
      <span style={{ display: "flex", gap: 2, padding: 3, background: "#151829" }}>
        {["#ff5c8a", "#ff7a3d", "#35d6b0", "#35d6b0", "#7c6cff"].map((c, i) => <i key={i} style={{ flex: i === 2 ? 2 : 1, height: 6, borderRadius: 2, background: c, opacity: 0.85 }} />)}
      </span>
    </span>
  );
}

// Téléphone vertical, avec sous-titres facultatifs
function Phone({ src, caption, karaoke }: { src: string; caption?: string; karaoke?: boolean }) {
  return (
    <span style={{ ...device, width: "44%", height: "88%", borderRadius: 10, border: "3px solid #1b1e30", position: "relative" }}>
      <Screen src={src} />
      {caption && (
        <span style={{ position: "absolute", left: 4, right: 4, bottom: "22%", textAlign: "center", fontSize: 6.5, fontWeight: 900, lineHeight: 1.15, color: "#fff", textShadow: "0 0 3px #000, 0 1px 3px #000", animation: "ti-pop 0.5s ease-out both" }}>
          {caption.split(" ").map((w, i) => (
            <span key={i} style={karaoke ? { animation: `ti-word 2.4s ${i * 0.4}s infinite` } : i === 2 ? { color: "#ffd400" } : undefined}>{w} </span>
          ))}
        </span>
      )}
      <span style={{ position: "absolute", top: 3, left: "50%", width: 14, height: 3, marginLeft: -7, borderRadius: 2, background: "#1b1e30" }} />
    </span>
  );
}

function TwoPhones() {
  return (
    <span style={{ display: "flex", gap: 6, width: "100%", height: "100%", alignItems: "center", justifyContent: "center" }}>
      <Phone src={gif("burst")} />
      <Phone src={gif("cinematic2")} caption="LA SUITE ICI" />
    </span>
  );
}

// Tablette avec sous-titre
function Tablet({ src, caption }: { src: string; caption: string }) {
  return (
    <span style={{ ...device, width: "66%", height: "88%", borderRadius: 9, border: "4px solid #1b1e30", position: "relative" }}>
      <Screen src={src} />
      <span style={{ position: "absolute", left: 4, right: 4, bottom: 8, textAlign: "center", fontSize: 6.5, fontWeight: 800, color: "#fff", textShadow: "0 0 3px #000" }}>{caption}</span>
    </span>
  );
}

// Grille d'images importées (Récit en images)
function Gallery() {
  return (
    <span style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4, width: "80%", height: "80%" }}>
      {["burst", "slowzoom", "fixed", "cinematic2"].map((name, i) => (
        <span key={name} style={{ position: "relative", overflow: "hidden", borderRadius: 5, border: "1px solid rgba(255,255,255,0.15)" }}>
          <Screen src={gif(name)} />
          <b style={{ position: "absolute", top: 2, left: 2, padding: "0 3px", fontSize: 6, borderRadius: 3, background: "rgba(0,0,0,0.65)", color: "#fff" }}>{i + 1}</b>
        </span>
      ))}
    </span>
  );
}

// Longue vidéo sur un écran, avec ciseaux et zones découpées
function LongVideo() {
  return (
    <span style={{ display: "flex", flexDirection: "column", alignItems: "center", width: "92%" }}>
      <span style={{ ...device, width: "100%", aspectRatio: "16 / 9", display: "flex", flexDirection: "column", border: "3px solid #1b1e30" }}>
        <span style={{ position: "relative", flex: 1, overflow: "hidden" }}>
          <Screen src={gif("cinematic")} />
          <span style={playBtn}>▶</span>
        </span>
        <span style={{ position: "relative", display: "flex", height: 7, background: "#151829" }}>
          <i style={{ position: "absolute", left: "18%", width: "16%", top: 1, bottom: 1, borderRadius: 2, background: "#ffd400" }} />
          <i style={{ position: "absolute", left: "58%", width: "14%", top: 1, bottom: 1, borderRadius: 2, background: "#35d6b0" }} />
          <i style={{ position: "absolute", top: 0, bottom: 0, width: 2, background: "#fff", animation: "ti-play 3s linear infinite" }} />
        </span>
      </span>
      <span style={{ width: "34%", height: 5, marginTop: -1, background: "#1b1e30", borderRadius: "0 0 4px 4px" }} />
      <span style={{ position: "absolute", left: 6, bottom: 6, fontSize: 13 }}>✂️</span>
    </span>
  );
}

// Conversation de messages
function Chat() {
  const bubbles = [
    { me: false, text: "Tu connais l'histoire ?" },
    { me: true, text: "Non, raconte !" },
    { me: false, text: "Napoléon et les Alpes…" },
  ];
  return (
    <span style={{ ...device, width: "52%", height: "88%", borderRadius: 10, border: "3px solid #1b1e30", background: "#10131f", display: "flex", flexDirection: "column", gap: 4, padding: "10px 5px 5px" }}>
      {bubbles.map((b, i) => (
        <span key={i} style={{ alignSelf: b.me ? "flex-end" : "flex-start", maxWidth: "88%", padding: "3px 5px", borderRadius: 6, fontSize: 5.5, lineHeight: 1.25, color: "#fff", background: b.me ? "#35b07e" : "#2b3048", animation: `ti-pop 0.4s ${i * 0.5}s ease-out both` }}>
          {b.text}
        </span>
      ))}
      <span style={{ marginTop: "auto", padding: "3px 4px", borderRadius: 5, fontSize: 5, color: "#fff", background: "#7c5cf5", textAlign: "center" }}>▶ Créer la vidéo</span>
    </span>
  );
}

// Micro et onde sonore
function Mic() {
  return (
    <span style={{ display: "flex", alignItems: "center", gap: 6, width: "90%", height: "80%" }}>
      <svg viewBox="0 0 40 70" style={{ width: "30%", height: "100%" }}>
        <rect x="11" y="4" width="18" height="34" rx="9" fill="#2a2f45" stroke="#8a8fae" strokeWidth="1.5" />
        {[10, 15, 20, 25, 30].map((y) => <line key={y} x1="13" x2="27" y1={y} y2={y} stroke="#555b7a" strokeWidth="1" />)}
        <path d="M6 26 v4 a14 14 0 0 0 28 0 v-4" fill="none" stroke="#8a8fae" strokeWidth="2" />
        <line x1="20" y1="44" x2="20" y2="60" stroke="#8a8fae" strokeWidth="2" />
        <rect x="10" y="60" width="20" height="4" rx="2" fill="#8a8fae" />
      </svg>
      <span style={{ flex: 1, display: "flex", alignItems: "center", gap: 2, height: "60%" }}>
        {Array.from({ length: 14 }, (_, i) => (
          <i key={i} style={{ flex: 1, height: `${30 + ((i * 37) % 70)}%`, borderRadius: 2, background: "linear-gradient(#b59cff, #7c5cf5)", animation: `ti-wave ${0.6 + (i % 4) * 0.15}s ${i * 0.07}s ease-in-out infinite`, transformOrigin: "center" }} />
        ))}
      </span>
    </span>
  );
}

// Croquis au crayon qui se dessine
function Sketch() {
  return (
    <svg viewBox="0 0 100 80" style={{ width: "86%", height: "80%", background: "#f4f1e8", borderRadius: 6 }}>
      <g fill="none" stroke="#3b3f55" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="300" style={{ animation: "ti-draw 2.5s ease-out both" }}>
        <circle cx="50" cy="22" r="9" />
        <path d="M50 31 v22 M50 38 l-12 8 M50 38 l12 -6 M50 53 l-9 16 M50 53 l9 16" />
        <path d="M10 72 h80" />
      </g>
      <text x="80" y="14" fontSize="10">✏️</text>
    </svg>
  );
}

// Le même personnage, en couleurs et animé
function Cartoon() {
  return (
    <svg viewBox="0 0 100 80" style={{ width: "86%", height: "80%", borderRadius: 6, background: "linear-gradient(#5b7bf0, #a996ff)" }}>
      <circle cx="80" cy="16" r="8" fill="#ffd400" />
      <rect x="0" y="66" width="100" height="14" fill="#35d6b0" />
      <g style={{ transformOrigin: "50px 60px", animation: "ti-pop 0.6s ease-out both" }}>
        <circle cx="50" cy="24" r="10" fill="#ffd9b0" />
        <circle cx="46" cy="22" r="1.4" fill="#1b1d2e" />
        <circle cx="54" cy="22" r="1.4" fill="#1b1d2e" />
        <path d="M45 28 q5 4 10 0" stroke="#1b1d2e" strokeWidth="1.2" fill="none" />
        <rect x="41" y="34" width="18" height="20" rx="5" fill="#ff5c8a" />
        <path d="M41 40 l-12 6 M59 40 l12 -8 M46 54 l-6 12 M54 54 l6 12" stroke="#ffd9b0" strokeWidth="4" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/* ---------- Styles ---------- */

const row: CSSProperties = { display: "flex", alignItems: "center", justifyContent: "center", gap: 10, width: "100%", margin: "6px 0 4px" };
const tile: CSSProperties = {
  position: "relative", display: "flex", alignItems: "center", justifyContent: "center", width: 132, height: 112, flex: "none",
  background: "radial-gradient(circle at 50% 40%, rgba(139,108,247,0.18), rgba(10,12,26,0.6) 70%)",
  border: "1px solid rgba(160,135,255,0.28)", borderRadius: 16, boxShadow: "inset 0 0 24px rgba(118,90,240,0.12)", overflow: "hidden",
};
const device: CSSProperties = { overflow: "hidden", borderRadius: 6, boxShadow: "0 6px 16px rgba(0,0,0,0.55)", border: "2px solid #1b1e30" };
const arrow: CSSProperties = { color: "#a996ff", fontSize: 20, fontWeight: 700 };
const playBtn: CSSProperties = {
  position: "absolute", left: "50%", top: "50%", width: 16, height: 16, margin: "-8px 0 0 -8px", display: "grid", placeItems: "center",
  borderRadius: "50%", background: "rgba(255,255,255,0.85)", color: "#1b1d2e", fontSize: 7,
};

export default TypeIllus;