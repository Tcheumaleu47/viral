// Moteur d'animation vectorielle : une animation = des formes + des images clés.
// renderSvg(anim, t) donne l'image SVG exacte à l'instant t (aperçu, miniatures et, plus tard, la vidéo).

import { assetById } from "./vectorAssets";

export type Ease = "linear" | "in" | "out" | "inOut" | "back" | "elastic" | "bounce" | "hold";
export type Kind = "rect" | "ellipse" | "star" | "polygon" | "line" | "arrow" | "text" | "path" | "heart" | "bolt" | "bubble" | "check" | "cross" | "person" | "asset";
export type Track = "x" | "y" | "scale" | "scaleX" | "scaleY" | "rotate" | "opacity" | "draw" | "blur" | "fill" | "walk" | "wave" | "talk" | "mood";

export interface Key {
  t: number; // secondes depuis le début de l'animation
  v: number | string; // valeur (couleur pour "fill")
  ease: Ease; // courbe vers l'image clé suivante
}

export interface Base {
  x: number;
  y: number;
  scale: number;
  scaleX: number;
  scaleY: number;
  rotate: number;
  opacity: number;
  draw: number; // 0 → 1 : tracé dessiné progressivement
  blur: number;
  fill: string;
  walk: number; // personnage : nombre de pas
  wave: number; // personnage : nombre de saluts
  talk: number; // personnage : mouvements de bouche
  mood: string; // personnage : expression (happy, neutral, sad, surprised, angry)
}

export interface VObj {
  id: string;
  name: string;
  kind: Kind;
  w: number;
  h: number;
  stroke: string; // "none" = sans contour
  strokeW: number;
  radius: number; // coins arrondis (rectangle)
  points: number; // branches (étoile) ou côtés (polygone)
  text: string;
  font: string;
  weight: number;
  d: string; // tracé libre dans une boîte -50…50
  glow: number; // lueur (0 = aucune)
  shadow: boolean;
  gradient: string; // "" = couleur unie, sinon deuxième couleur du dégradé
  look?: "stick" | "toon"; // personnage : bâton ou cartoon
  hair?: "none" | "short" | "long" | "spiky" | "bun"; // personnage cartoon
  hairColor?: string;
  skin?: string;
  asset?: string; // dessin de la bibliothèque
  hidden?: boolean;
  locked?: boolean;
  base: Base;
  tracks: Partial<Record<Track, Key[]>>;
}

export interface VectorAnim {
  id: string;
  name: string;
  start: number; // moment d'apparition dans la vidéo (secondes)
  duration: number; // durée de l'animation (secondes)
  loop: boolean; // rejouer en boucle jusqu'à la fin de "hold"
  hold: number; // temps d'affichage total dans la vidéo (0 = durée de l'animation)
  bg: string; // "none" = transparent par-dessus la vidéo
  objects: VObj[];
}

export const TRACKS: { id: Track; label: string; step: number; min?: number; max?: number; person?: boolean }[] = [
  { id: "x", label: "Position X", step: 1 },
  { id: "y", label: "Position Y", step: 1 },
  { id: "scale", label: "Échelle", step: 0.01, min: 0 },
  { id: "scaleX", label: "Étirer largeur", step: 0.01 },
  { id: "scaleY", label: "Étirer hauteur", step: 0.01 },
  { id: "rotate", label: "Rotation", step: 1 },
  { id: "opacity", label: "Opacité", step: 0.01, min: 0, max: 1 },
  { id: "draw", label: "Tracé", step: 0.01, min: 0, max: 1 },
  { id: "blur", label: "Flou", step: 0.5, min: 0 },
  { id: "fill", label: "Couleur", step: 0 },
  { id: "walk", label: "Pas (marche)", step: 0.05, person: true },
  { id: "wave", label: "Salut (bras)", step: 0.05, min: 0, person: true },
  { id: "talk", label: "Parole (bouche)", step: 0.1, min: 0, person: true },
  { id: "mood", label: "Expression", step: 0, person: true },
];

const DEFAULTS: Base = { x: 0, y: 0, scale: 1, scaleX: 1, scaleY: 1, rotate: 0, opacity: 1, draw: 1, blur: 0, fill: "#7c5cf5", walk: 0, wave: 0, talk: 0, mood: "happy" };

export const EASES: { id: Ease; label: string }[] = [
  { id: "linear", label: "Linéaire" },
  { id: "in", label: "Accélère" },
  { id: "out", label: "Ralentit" },
  { id: "inOut", label: "Doux" },
  { id: "back", label: "Dépasse" },
  { id: "elastic", label: "Élastique" },
  { id: "bounce", label: "Rebond" },
  { id: "hold", label: "Saut (fixe)" },
];

export function sizeOf(format: string) {
  return format === "16:9" ? { W: 1920, H: 1080 } : { W: 1080, H: 1920 };
}

export const uid = () => Math.random().toString(36).slice(2, 10);

// ---------- Courbes ----------
export function ease(kind: Ease, p: number): number {
  const x = Math.min(1, Math.max(0, p));
  switch (kind) {
    case "linear": return x;
    case "in": return x * x * x;
    case "out": return 1 - Math.pow(1 - x, 3);
    case "inOut": return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    case "back": { const c = 1.70158; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); }
    case "elastic": return x === 0 || x === 1 ? x : Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
    case "bounce": {
      const n = 7.5625, d = 2.75;
      let y = x;
      if (y < 1 / d) return n * y * y;
      if (y < 2 / d) return n * (y -= 1.5 / d) * y + 0.75;
      if (y < 2.5 / d) return n * (y -= 2.25 / d) * y + 0.9375;
      return n * (y -= 2.625 / d) * y + 0.984375;
    }
    case "hold": return x < 1 ? 0 : 1;
  }
}

// ---------- Couleurs ----------
function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mixColor(a: string, b: string, p: number) {
  const ca = hexToRgb(a), cb = hexToRgb(b);
  if (!ca || !cb) return p < 0.5 ? a : b;
  const c = ca.map((v, i) => Math.round(v + (cb[i] - v) * p));
  return "#" + c.map((v) => Math.min(255, Math.max(0, v)).toString(16).padStart(2, "0")).join("");
}

// ---------- Valeur d'une propriété à l'instant t ----------
export function valueAt(o: VObj, track: Track, t: number): number | string {
  const keys = o.tracks[track];
  if (!keys || keys.length === 0) return o.base[track] ?? DEFAULTS[track];
  if (t <= keys[0].t) return keys[0].v;
  const last = keys[keys.length - 1];
  if (t >= last.t) return last.v;
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (t >= a.t && t <= b.t) {
      const p = ease(a.ease, b.t === a.t ? 1 : (t - a.t) / (b.t - a.t));
      if (track === "mood") return t < b.t ? a.v : b.v; // une expression change d'un coup
      if (track === "fill") return mixColor(String(a.v), String(b.v), p);
      return Number(a.v) + (Number(b.v) - Number(a.v)) * p;
    }
  }
  return last.v;
}

export function stateAt(o: VObj, t: number): Base {
  return {
    x: Number(valueAt(o, "x", t)),
    y: Number(valueAt(o, "y", t)),
    scale: Number(valueAt(o, "scale", t)),
    scaleX: Number(valueAt(o, "scaleX", t)),
    scaleY: Number(valueAt(o, "scaleY", t)),
    rotate: Number(valueAt(o, "rotate", t)),
    opacity: Number(valueAt(o, "opacity", t)),
    draw: Number(valueAt(o, "draw", t)),
    blur: Number(valueAt(o, "blur", t)),
    fill: String(valueAt(o, "fill", t)),
    walk: Number(valueAt(o, "walk", t)),
    wave: Number(valueAt(o, "wave", t)),
    talk: Number(valueAt(o, "talk", t)),
    mood: String(valueAt(o, "mood", t)),
  };
}

// Ajoute (ou remplace) une image clé, triée par temps
export function setKey(o: VObj, track: Track, t: number, v: number | string, kind?: Ease): VObj {
  const keys = [...(o.tracks[track] ?? [])];
  const time = Math.round(t * 100) / 100;
  const i = keys.findIndex((k) => Math.abs(k.t - time) < 0.005);
  if (i >= 0) keys[i] = { ...keys[i], v, ease: kind ?? keys[i].ease };
  else keys.push({ t: time, v, ease: kind ?? "inOut" });
  keys.sort((a, b) => a.t - b.t);
  return { ...o, tracks: { ...o.tracks, [track]: keys } };
}

// Change une valeur : si la propriété est animée → image clé à l'instant t, sinon valeur de base
export function changeValue(o: VObj, track: Track, t: number, v: number | string): VObj {
  if (o.tracks[track]?.length) return setKey(o, track, t, v);
  return { ...o, base: { ...o.base, [track]: v } };
}

// ---------- Formes prêtes (boîte -50…50) ----------
export const SHAPE_PATHS: Partial<Record<Kind, string>> = {
  heart: "M0 45 C-10 35 -50 12 -50 -15 C-50 -38 -30 -48 -16 -48 C-6 -48 0 -40 0 -32 C0 -40 6 -48 16 -48 C30 -48 50 -38 50 -15 C50 12 10 35 0 45 Z",
  bolt: "M10 -50 L-35 8 L-4 8 L-12 50 L35 -10 L4 -10 Z",
  bubble: "M-42 -40 L42 -40 Q50 -40 50 -32 L50 18 Q50 26 42 26 L-5 26 L-25 46 L-22 26 L-42 26 Q-50 26 -50 18 L-50 -32 Q-50 -40 -42 -40 Z",
  check: "M-40 2 L-12 30 L42 -30",
  cross: "M-35 -35 L35 35 M35 -35 L-35 35",
  arrow: "M-50 0 L38 0 M14 -24 L40 0 L14 24",
};

function starPoints(n: number, w: number, h: number, inner: number) {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? 1 : inner;
    const a = (Math.PI * i) / n - Math.PI / 2;
    pts.push(`${((Math.cos(a) * r * w) / 2).toFixed(1)},${((Math.sin(a) * r * h) / 2).toFixed(1)}`);
  }
  return pts.join(" ");
}

function polyPoints(n: number, w: number, h: number) {
  const pts: string[] = [];
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 * i) / n - Math.PI / 2;
    pts.push(`${((Math.cos(a) * w) / 2).toFixed(1)},${((Math.sin(a) * h) / 2).toFixed(1)}`);
  }
  return pts.join(" ");
}

// Agrandit un tracé de la boîte -50…50 à la taille de l'objet (les traits gardent leur vraie épaisseur)
export function scalePath(d: string, sx: number, sy: number) {
  let i = 0;
  return d.replace(/-?\d*\.?\d+(?:e-?\d+)?|[A-Za-z]/g, (tok) => {
    if (/[A-Za-z]/.test(tok)) { i = 0; return tok; }
    const v = Number(tok) * (i++ % 2 === 0 ? sx : sy);
    return String(Math.round(v * 100) / 100);
  });
}

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Formes qui n'ont qu'un contour (pas de remplissage)
export const isStrokeOnly = (k: Kind) => k === "line" || k === "check" || k === "cross" || k === "arrow";

// ---------- Rendu d'un objet ----------
function renderObject(o: VObj, t: number, opts: { ids: boolean }): string {
  if (o.hidden) return "";
  const s = stateAt(o, t);
  if (s.opacity <= 0.001) return "";
  const draw = Math.min(1, Math.max(0, s.draw));
  const strokeOnly = isStrokeOnly(o.kind) || o.kind === "path";
  const fillId = `g-${o.id}`;
  const fillPaint = o.gradient && !strokeOnly ? `url(#${fillId})` : s.fill;
  // Pendant le tracé, le remplissage arrive à la fin (comme un dessin qu'on colorie)
  const fillOpacity = strokeOnly ? 0 : draw >= 1 ? 1 : Math.max(0, (draw - 0.65) / 0.35);
  const stroke = strokeOnly ? (o.stroke === "none" ? s.fill : o.stroke) : o.stroke;
  const strokeW = strokeOnly ? Math.max(1, o.strokeW) : o.strokeW;
  const hasStroke = stroke !== "none" && strokeW > 0;
  // Un objet sans contour qu'on « dessine » reçoit un contour temporaire de sa couleur
  const drawStroke = !hasStroke && draw < 1 && o.kind !== "text" ? s.fill : stroke;
  const drawW = !hasStroke && draw < 1 && o.kind !== "text" ? 6 : strokeW;
  const dash = draw < 1 && o.kind !== "text" ? ` pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="${(1 - draw).toFixed(4)}"` : "";
  const paint = `fill="${strokeOnly ? "none" : fillPaint}" fill-opacity="${fillOpacity.toFixed(3)}" stroke="${draw < 1 || hasStroke ? drawStroke : "none"}" stroke-width="${drawW}" stroke-linecap="round" stroke-linejoin="round"${dash}`;
  const { w, h } = o;
  let shape = "";
  switch (o.kind) {
    case "rect":
      shape = `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${Math.min(o.radius, w / 2, h / 2)}" ${paint}/>`;
      break;
    case "ellipse":
      shape = `<ellipse cx="0" cy="0" rx="${w / 2}" ry="${h / 2}" ${paint}/>`;
      break;
    case "star":
      shape = `<polygon points="${starPoints(Math.max(3, o.points), w, h, 0.45)}" ${paint}/>`;
      break;
    case "polygon":
      shape = `<polygon points="${polyPoints(Math.max(3, o.points), w, h)}" ${paint}/>`;
      break;
    case "line":
      shape = `<path d="M${-w / 2} 0 L${w / 2} 0" ${paint}/>`;
      break;
    case "text": {
      const full = o.text || "Texte";
      const shown = draw >= 1 ? full : full.slice(0, Math.round(full.length * draw)); // machine à écrire
      const lines = shown.split("\n");
      const size = h;
      const strokeTxt = hasStroke ? ` stroke="${stroke}" stroke-width="${strokeW}" paint-order="stroke" stroke-linejoin="round"` : "";
      shape = `<text x="0" y="0" text-anchor="middle" dominant-baseline="central" font-family="${esc(o.font)}" font-weight="${o.weight}" font-size="${size}" fill="${fillPaint}"${strokeTxt}>${lines
        .map((l, i) => `<tspan x="0" dy="${i === 0 ? -((lines.length - 1) * size * 1.1) / 2 : size * 1.1}">${esc(l) || " "}</tspan>`)
        .join("")}</text>`;
      break;
    }
    case "asset": {
      const as = assetById(o.asset);
      const op = draw >= 1 ? 1 : Math.max(0, draw);
      shape = `<g transform="scale(${(w / 100).toFixed(4)} ${(h / 100).toFixed(4)})" opacity="${op.toFixed(3)}">${as ? as.svg(o.gradient ? fillPaint : s.fill) : ""}</g>`;
      break;
    }
    case "person": {
      // Personnage : les bras et les jambes bougent avec "walk" (pas) et "wave" (salut)
      const L = h; // taille du personnage
      const r = L * 0.11; // tête
      const lw = Math.max(2, o.strokeW || L * 0.035);
      const sw = Math.sin(s.walk * Math.PI * 2);
      const raise = Math.min(1, Math.max(0, s.wave * 4));
      const neck = -L / 2 + r * 2.1, hip = L * 0.08, foot = L / 2;
      const legLen = (foot - hip) / 2, armLen = L * 0.17;
      const toon = (o.look ?? "stick") !== "stick";
      const sx = toon ? L * 0.115 : 0, hx = toon ? L * 0.055 : 0; // épaules et hanches
      const deg = (a: number) => (a * Math.PI) / 180;
      const limb = (x0: number, y0: number, a1: number, a2: number, len: number) => {
        const x1 = x0 + Math.sin(deg(a1)) * len, y1 = y0 + Math.cos(deg(a1)) * len;
        const x2 = x1 + Math.sin(deg(a2)) * len, y2 = y1 + Math.cos(deg(a2)) * len;
        return `M${x0.toFixed(1)} ${y0.toFixed(1)} L${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}`;
      };
      const legA = sw * 26, kneeA = Math.max(0, sw) * 30, kneeB = Math.max(0, -sw) * 30;
      const shoulder = neck + L * 0.04;
      const armL = limb(-sx, shoulder, -sw * 22 - 12, -sw * 22 - 4, armLen);
      const waveA = 150 + Math.sin(s.wave * Math.PI * 2) * 22;
      const armR = raise > 0 ? limb(sx, shoulder, sw * 22 + 12 + (waveA - 12) * raise, sw * 22 + 4 + (waveA + 15 - 4) * raise, armLen) : limb(sx, shoulder, sw * 22 + 12, sw * 22 + 4, armLen);
      const legs = limb(-hx, hip, legA, legA - kneeA, legLen) + " " + limb(hx, hip, -legA, -legA - kneeB, legLen);
      const line = o.stroke === "none" ? s.fill : o.stroke;
      const dashP = draw < 1 ? ` pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="${(1 - draw).toFixed(4)}"` : "";
      const strokeAttr = `fill="none" stroke="${line}" stroke-width="${lw}" stroke-linecap="round" stroke-linejoin="round"${dashP}`;
      // Visage : expression ("mood") et bouche qui parle ("talk")
      const mood = String(s.mood || "happy");
      const talkOpen = s.talk > 0 ? Math.abs(Math.sin(s.talk * Math.PI * 2)) : 0;
      const hy = -L / 2 + r; // centre de la tête
      const face = (ink: string, op: number) => {
        const n = (v: number) => v.toFixed(1);
        const ex = r * 0.36, ey = hy - r * 0.08, er = r * 0.12;
        const fo2 = ` fill-opacity="${op.toFixed(3)}"`, so2 = ` stroke-opacity="${op.toFixed(3)}"`;
        let out = "";
        if (mood === "surprised") {
          out += [-ex, ex].map((x) => `<circle cx="${n(x)}" cy="${n(ey)}" r="${n(er * 1.9)}" fill="#fff"${fo2} stroke="${ink}"${so2} stroke-width="${n(r * 0.06)}"/><circle cx="${n(x)}" cy="${n(ey)}" r="${n(er)}" fill="${ink}"${fo2}/>`).join("");
        } else if (mood === "happy" && talkOpen < 0.08) {
          out += [-ex, ex].map((x) => `<path d="M${n(x - er * 1.4)} ${n(ey + er * 0.4)} Q${n(x)} ${n(ey - er * 1.6)} ${n(x + er * 1.4)} ${n(ey + er * 0.4)}" fill="none" stroke="${ink}"${so2} stroke-width="${n(r * 0.1)}" stroke-linecap="round"/>`).join("");
        } else {
          out += [-ex, ex].map((x) => `<circle cx="${n(x)}" cy="${n(ey)}" r="${n(er)}" fill="${ink}"${fo2}/>`).join("");
        }
        // Sourcils
        const by = ey - r * 0.3, bw = r * 0.22;
        if (mood === "sad") out += `<path d="M${n(-ex - bw)} ${n(by)} L${n(-ex + bw)} ${n(by - r * 0.12)} M${n(ex - bw)} ${n(by - r * 0.12)} L${n(ex + bw)} ${n(by)}" stroke="${ink}"${so2} stroke-width="${n(r * 0.08)}" stroke-linecap="round"/>`;
        if (mood === "angry") out += `<path d="M${n(-ex - bw)} ${n(by - r * 0.12)} L${n(-ex + bw)} ${n(by + r * 0.04)} M${n(ex - bw)} ${n(by + r * 0.04)} L${n(ex + bw)} ${n(by - r * 0.12)}" stroke="${ink}"${so2} stroke-width="${n(r * 0.1)}" stroke-linecap="round"/>`;
        if (mood === "surprised") out += `<path d="M${n(-ex - bw)} ${n(by - r * 0.14)} Q${n(-ex)} ${n(by - r * 0.3)} ${n(-ex + bw)} ${n(by - r * 0.14)} M${n(ex - bw)} ${n(by - r * 0.14)} Q${n(ex)} ${n(by - r * 0.3)} ${n(ex + bw)} ${n(by - r * 0.14)}" fill="none" stroke="${ink}"${so2} stroke-width="${n(r * 0.07)}" stroke-linecap="round"/>`;
        // Bouche
        const my = hy + r * 0.42, mw = r * 0.34;
        if (talkOpen >= 0.08) out += `<ellipse cx="0" cy="${n(my)}" rx="${n(mw * 0.7)}" ry="${n(r * (0.05 + 0.2 * talkOpen))}" fill="#7a2030"${fo2} stroke="${ink}"${so2} stroke-width="${n(r * 0.05)}"/>`;
        else if (mood === "happy") out += `<path d="M${n(-mw)} ${n(my - r * 0.05)} Q0 ${n(my + r * 0.28)} ${n(mw)} ${n(my - r * 0.05)}" fill="none" stroke="${ink}"${so2} stroke-width="${n(r * 0.09)}" stroke-linecap="round"/>`;
        else if (mood === "sad") out += `<path d="M${n(-mw)} ${n(my + r * 0.12)} Q0 ${n(my - r * 0.16)} ${n(mw)} ${n(my + r * 0.12)}" fill="none" stroke="${ink}"${so2} stroke-width="${n(r * 0.09)}" stroke-linecap="round"/>`;
        else if (mood === "surprised") out += `<ellipse cx="0" cy="${n(my + r * 0.04)}" rx="${n(r * 0.12)}" ry="${n(r * 0.16)}" fill="#7a2030"${fo2} stroke="${ink}"${so2} stroke-width="${n(r * 0.05)}"/>`;
        else if (mood === "angry") out += `<path d="M${n(-mw)} ${n(my + r * 0.08)} L${n(mw)} ${n(my - r * 0.02)}" stroke="${ink}"${so2} stroke-width="${n(r * 0.1)}" stroke-linecap="round"/>`;
        else out += `<path d="M${n(-mw * 0.8)} ${n(my)} L${n(mw * 0.8)} ${n(my)}" stroke="${ink}"${so2} stroke-width="${n(r * 0.09)}" stroke-linecap="round"/>`;
        return out;
      };
      if (!toon) {
        shape = `<path d="${legs} ${armL} ${armR} M0 ${neck.toFixed(1)} L0 ${hip.toFixed(1)}" ${strokeAttr}/><circle cx="0" cy="${hy.toFixed(1)}" r="${r.toFixed(1)}" ${strokeAttr}/>` + (draw >= 1 ? face(line, 1) : "");
      } else {
        const skin = o.skin ?? "#f5c9a0";
        const hc = o.hairColor ?? "#4a2f1f";
        const hair = o.hair ?? "short";
        const fo = draw >= 1 ? 1 : Math.max(0, (draw - 0.65) / 0.35);
        const F = (v: number) => v.toFixed(1);
        const R = r * 1.05;
        const backHair = hair === "long" ? `<rect x="${F(-R * 1.08)}" y="${F(hy - R)}" width="${F(R * 2.16)}" height="${F(R * 2.3)}" rx="${F(R)}" fill="${hc}" fill-opacity="${fo.toFixed(3)}"/>` : "";
        let cap = "";
        if (hair === "short" || hair === "long" || hair === "bun") cap = `<path d="M${F(-R * 1.04)} ${F(hy + R * 0.1)} A${F(R * 1.04)} ${F(R * 1.04)} 0 0 1 ${F(R * 1.04)} ${F(hy + R * 0.1)} Q${F(R * 0.6)} ${F(hy - R * 0.55)} ${F(-R * 0.1)} ${F(hy - R * 0.5)} Q${F(-R * 0.7)} ${F(hy - R * 0.45)} ${F(-R * 1.04)} ${F(hy + R * 0.1)} Z" fill="${hc}" fill-opacity="${fo.toFixed(3)}"/>`;
        if (hair === "bun") cap += `<circle cx="0" cy="${F(hy - R * 1.15)}" r="${F(R * 0.42)}" fill="${hc}" fill-opacity="${fo.toFixed(3)}"/>`;
        if (hair === "spiky") cap = `<path d="M${F(-R)} ${F(hy - R * 0.1)} L${F(-R * 0.9)} ${F(hy - R * 1.25)} L${F(-R * 0.45)} ${F(hy - R * 0.75)} L${F(-R * 0.1)} ${F(hy - R * 1.45)} L${F(R * 0.25)} ${F(hy - R * 0.8)} L${F(R * 0.75)} ${F(hy - R * 1.3)} L${F(R * 0.8)} ${F(hy - R * 0.55)} L${F(R)} ${F(hy - R * 0.1)} Q0 ${F(hy - R * 0.55)} ${F(-R)} ${F(hy - R * 0.1)} Z" fill="${hc}" fill-opacity="${fo.toFixed(3)}"/>`;
        shape = `<path d="${legs}" fill="none" stroke="${line}" stroke-width="${(lw * 2.2).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"${dashP}/>`
          + backHair
          + `<rect x="${(-L * 0.13).toFixed(1)}" y="${neck.toFixed(1)}" width="${(L * 0.26).toFixed(1)}" height="${(hip - neck + lw).toFixed(1)}" rx="${(L * 0.08).toFixed(1)}" fill="${fillPaint}" fill-opacity="${fo.toFixed(3)}"/>`
          + `<path d="${armL} ${armR}" fill="none" stroke="${skin}" stroke-opacity="${fo.toFixed(3)}" stroke-width="${(lw * 1.8).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>`
          + `<circle cx="0" cy="${hy.toFixed(1)}" r="${R.toFixed(1)}" fill="${skin}" fill-opacity="${fo.toFixed(3)}" stroke="${line}" stroke-width="${(lw * 0.6).toFixed(1)}"${dashP}/>`
          + face("#222", fo)
          + cap;
      }
      break;
    }
    default: {
      const d = o.kind === "path" ? o.d : SHAPE_PATHS[o.kind] ?? "";
      shape = `<path d="${scalePath(d, w / 100, h / 100)}" ${paint}/>`;
    }
  }

  const defs: string[] = [];
  if (o.gradient && !strokeOnly) defs.push(`<linearGradient id="${fillId}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${s.fill}"/><stop offset="1" stop-color="${o.gradient}"/></linearGradient>`);
  const fx: string[] = [];
  if (s.blur > 0.05) fx.push(`<feGaussianBlur in="SourceGraphic" stdDeviation="${s.blur.toFixed(2)}" result="src"/>`);
  const src = s.blur > 0.05 ? "src" : "SourceGraphic";
  if (o.glow > 0) fx.push(`<feGaussianBlur in="${src}" stdDeviation="${o.glow}" result="glow"/>`);
  if (o.shadow) fx.push(`<feDropShadow in="${src}" dx="0" dy="${Math.max(6, o.h * 0.05).toFixed(1)}" stdDeviation="${Math.max(6, o.h * 0.06).toFixed(1)}" flood-color="#000" flood-opacity="0.55" result="shadow"/>`);
  if (fx.length) {
    const merge = [o.shadow ? "shadow" : "", o.glow > 0 ? "glow" : "", o.glow > 0 ? "glow" : "", src].filter(Boolean);
    fx.push(`<feMerge>${merge.map((m) => `<feMergeNode in="${m}"/>`).join("")}</feMerge>`);
    defs.push(`<filter id="f-${o.id}" x="-50%" y="-50%" width="200%" height="200%">${fx.join("")}</filter>`);
  }
  const transform = `translate(${s.x.toFixed(2)} ${s.y.toFixed(2)}) rotate(${s.rotate.toFixed(2)}) scale(${(s.scale * s.scaleX).toFixed(4)} ${(s.scale * s.scaleY).toFixed(4)})`;
  const filter = fx.length ? ` filter="url(#f-${o.id})"` : "";
  const data = opts.ids ? ` data-id="${o.id}"` : "";
  return `${defs.length ? `<defs>${defs.join("")}</defs>` : ""}<g${data} transform="${transform}" opacity="${s.opacity.toFixed(3)}"${filter}>${shape}</g>`;
}

// ---------- Rendu complet ----------
export function renderSvg(anim: VectorAnim, t: number, W: number, H: number, opts: { ids?: boolean; checker?: boolean } = {}): string {
  const body = anim.objects.map((o) => renderObject(o, t, { ids: Boolean(opts.ids) })).join("");
  const bg = anim.bg && anim.bg !== "none" ? `<rect width="${W}" height="${H}" fill="${anim.bg}"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">${bg}${body}</svg>`;
}

// Moment dans l'animation correspondant au temps t de la vidéo (null = pas visible)
export function localTime(anim: VectorAnim, videoT: number): number | null {
  const shown = anim.hold > 0 ? anim.hold : anim.duration;
  const lt = videoT - anim.start;
  if (lt < 0 || lt > shown) return null;
  return anim.loop && anim.duration > 0 ? lt % anim.duration : Math.min(lt, anim.duration);
}

// ---------- Nouveaux objets ----------
const NAMES: Record<Kind, string> = {
  rect: "Rectangle", ellipse: "Cercle", star: "Étoile", polygon: "Polygone", line: "Ligne", arrow: "Flèche", text: "Texte",
  path: "Dessin", heart: "Cœur", bolt: "Éclair", bubble: "Bulle", check: "Coche", cross: "Croix", person: "Personnage", asset: "Dessin",
};

export function newObject(kind: Kind, x: number, y: number, w: number, h: number, fill = "#7c5cf5"): VObj {
  const strokeOnly = isStrokeOnly(kind);
  return {
    id: uid(),
    name: NAMES[kind],
    kind,
    w: Math.max(4, w),
    h: Math.max(kind === "line" ? 0 : 4, h),
    stroke: strokeOnly ? fill : "none",
    strokeW: strokeOnly ? 14 : 0,
    radius: kind === "rect" ? 24 : 0,
    points: kind === "star" ? 5 : 6,
    text: kind === "text" ? "TON TEXTE" : "",
    font: "Arial Black, Arial, sans-serif",
    weight: 900,
    d: "",
    glow: 0,
    shadow: false,
    gradient: "",
    look: kind === "person" ? "toon" : undefined,
    hair: kind === "person" ? "short" : undefined,
    hairColor: kind === "person" ? "#4a2f1f" : undefined,
    skin: kind === "person" ? "#f5c9a0" : undefined,
    base: { x, y, scale: 1, scaleX: 1, scaleY: 1, rotate: 0, opacity: 1, draw: 1, blur: 0, fill: kind === "text" ? "#ffffff" : fill, walk: 0, wave: 0, talk: 0, mood: "happy" },
    tracks: {},
  };
}

// Ajoute un dessin de la bibliothèque (taille = hauteur dans la vidéo)
export function newAssetObject(id: string, x: number, y: number, size: number): VObj | null {
  const as = assetById(id);
  if (!as) return null;
  return { ...newObject("asset", x, y, Math.round(size * as.ratio), Math.round(size), as.color), name: as.label, asset: id };
}

export function newAnim(name = "Animation 1"): VectorAnim {
  return { id: uid(), name, start: 0, duration: 3, loop: false, hold: 0, bg: "none", objects: [] };
}

// ---------- Animations en 1 clic (sur l'objet choisi, à partir de l'instant t) ----------
export const PRESETS: { id: string; label: string; textOnly?: boolean; personOnly?: boolean }[] = [
  { id: "walkIn", label: "🚶 Arrive en marchant", personOnly: true },
  { id: "walkOut", label: "🚶 Part en marchant", personOnly: true },
  { id: "walkHere", label: "👣 Marche sur place", personOnly: true },
  { id: "hello", label: "👋 Salue", personOnly: true },
  { id: "jump", label: "🦘 Saute", personOnly: true },
  { id: "talk", label: "🗣️ Parle jusqu'à la fin", personOnly: true },
  { id: "surprise", label: "😮 Devient surpris", personOnly: true },
  { id: "sadden", label: "😢 Devient triste", personOnly: true },
  { id: "anger", label: "😠 Se fâche", personOnly: true },
  { id: "pop", label: "💥 Pop" },
  { id: "slideL", label: "➡️ Entre de la gauche" },
  { id: "slideR", label: "⬅️ Entre de la droite" },
  { id: "slideUp", label: "⬆️ Monte du bas" },
  { id: "drop", label: "🏀 Tombe et rebondit" },
  { id: "draw", label: "✏️ Se dessine" },
  { id: "type", label: "⌨️ Machine à écrire", textOnly: true },
  { id: "pulse", label: "💓 Pulsation" },
  { id: "spin", label: "🌀 Tourne" },
  { id: "shake", label: "📳 Secousse" },
  { id: "wobble", label: "🍮 Gélatine" },
  { id: "blurIn", label: "🌫️ Sort du flou" },
  { id: "fadeOut", label: "👋 Disparaît" },
];

export function applyPreset(o: VObj, id: string, t: number, W: number, H: number, duration: number): VObj {
  const s = stateAt(o, t);
  const T = (dt: number) => Math.min(duration, Math.round((t + dt) * 100) / 100);
  let n = o;
  const k = (track: Track, dt: number, v: number | string, e: Ease = "out") => (n = setKey(n, track, T(dt), v, e));
  switch (id) {
    case "talk": { const len = Math.max(0.5, duration - t); k("talk", 0, 0, "linear"); k("talk", len, Math.round(len * 3.5), "hold"); break; }
    case "surprise": k("mood", 0, String(s.mood), "hold"); k("mood", 0.01, "surprised", "hold"); k("scale", 0.01, s.scale, "out"); k("scale", 0.15, s.scale * 1.08, "out"); k("scale", 0.35, s.scale); break;
    case "sadden": k("mood", 0, String(s.mood), "hold"); k("mood", 0.01, "sad", "hold"); k("y", 0.01, s.y, "inOut"); k("y", 0.5, s.y + o.h * 0.03); break;
    case "anger": k("mood", 0, String(s.mood), "hold"); k("mood", 0.01, "angry", "hold"); [0.02, 0.07, 0.12, 0.17, 0.22].forEach((dt, i) => k("x", dt, s.x + (i === 4 ? 0 : i % 2 ? -10 : 10), "linear")); break;
    case "walkIn": k("x", 0, -o.w * s.scale, "linear"); k("x", 2, s.x); k("walk", 0, s.walk, "linear"); k("walk", 2, s.walk + 4, "hold"); break;
    case "walkOut": k("x", 0, s.x, "linear"); k("x", 2, W + o.w * s.scale); k("walk", 0, s.walk, "linear"); k("walk", 2, s.walk + 4, "hold"); break;
    case "walkHere": k("walk", 0, s.walk, "linear"); k("walk", 2, s.walk + 4, "hold"); break;
    case "hello": k("wave", 0, 0, "linear"); k("wave", 1.6, 3, "hold"); k("wave", 1.7, 0, "hold"); break;
    case "jump": k("y", 0, s.y, "out"); k("y", 0.3, s.y - o.h * 0.35, "in"); k("y", 0.6, s.y, "out"); k("scaleY", 0, 1, "out"); k("scaleY", 0.08, 0.85, "out"); k("scaleY", 0.2, 1.05, "inOut"); k("scaleY", 0.6, 1, "out"); k("scaleY", 0.66, 0.88, "out"); k("scaleY", 0.8, 1); break;
    case "pop": k("scale", 0, 0, "back"); k("scale", 0.45, s.scale); k("opacity", 0, 0, "out"); k("opacity", 0.15, s.opacity); break;
    case "slideL": k("x", 0, -o.w * s.scale, "out"); k("x", 0.6, s.x); break;
    case "slideR": k("x", 0, W + o.w * s.scale, "out"); k("x", 0.6, s.x); break;
    case "slideUp": k("y", 0, H + o.h * s.scale, "out"); k("y", 0.6, s.y); k("opacity", 0, 0, "out"); k("opacity", 0.3, s.opacity); break;
    case "drop": k("y", 0, -o.h * s.scale, "bounce"); k("y", 0.9, s.y); break;
    case "draw": k("draw", 0, 0, "inOut"); k("draw", 1, 1); break;
    case "type": k("draw", 0, 0, "linear"); k("draw", Math.max(0.6, (o.text.length || 8) * 0.06), 1); break;
    case "pulse": k("scale", 0, s.scale, "inOut"); k("scale", 0.3, s.scale * 1.15, "inOut"); k("scale", 0.6, s.scale, "inOut"); k("scale", 0.9, s.scale * 1.15, "inOut"); k("scale", 1.2, s.scale); break;
    case "spin": k("rotate", 0, s.rotate, "inOut"); k("rotate", 1, s.rotate + 360); break;
    case "shake": [0, 0.06, 0.12, 0.18, 0.24, 0.3, 0.36].forEach((dt, i) => k("x", dt, s.x + (i === 6 ? 0 : i % 2 ? -18 : 18), "linear")); break;
    case "wobble": k("scaleX", 0, 1, "out"); k("scaleY", 0, 1, "out"); k("scaleX", 0.12, 1.25, "out"); k("scaleY", 0.12, 0.75, "out"); k("scaleX", 0.3, 0.85, "out"); k("scaleY", 0.3, 1.15, "out"); k("scaleX", 0.5, 1.05, "out"); k("scaleY", 0.5, 0.95, "out"); k("scaleX", 0.7, 1); k("scaleY", 0.7, 1); break;
    case "blurIn": k("blur", 0, 30, "out"); k("blur", 0.6, 0); k("opacity", 0, 0, "out"); k("opacity", 0.4, s.opacity); break;
    case "fadeOut": k("opacity", 0, s.opacity, "in"); k("opacity", 0.5, 0); k("scale", 0, s.scale, "in"); k("scale", 0.5, s.scale * 0.8); break;
  }
  return n;
}

// ---------- Modèles d'animations complètes ----------
export const TEMPLATES: { id: string; label: string }[] = [
  { id: "title", label: "🔥 Titre qui claque" },
  { id: "arrow", label: "👉 Flèche qui pointe" },
  { id: "heart", label: "❤️ Cœur qui bat" },
  { id: "check", label: "✅ Validé" },
  { id: "sub", label: "🔔 Abonne-toi" },
];

export function makeTemplate(id: string, W: number, H: number): VectorAnim {
  const cx = W / 2, cy = H / 2;
  const a = newAnim(TEMPLATES.find((tp) => tp.id === id)?.label.replace(/^\S+\s/, "") ?? "Animation");
  const S = Math.min(W, H);
  if (id === "title") {
    const bar = { ...newObject("rect", cx, cy, S * 0.86, S * 0.2, "#ff3b5c"), name: "Bandeau", radius: 30, gradient: "#ff9a3c", shadow: true };
    const txt = { ...newObject("text", cx, cy, S * 0.8, S * 0.1), text: "INCROYABLE !", stroke: "#000000", strokeW: 6 };
    a.objects = [applyPreset(applyPreset(bar, "slideL", 0, W, H, 3), "fadeOut", 2.4, W, H, 3), applyPreset(applyPreset(applyPreset(txt, "pop", 0.35, W, H, 3), "shake", 1, W, H, 3), "fadeOut", 2.4, W, H, 3)];
  } else if (id === "arrow") {
    const arrow = { ...newObject("arrow", cx, cy, S * 0.5, S * 0.3, "#ffd23f"), strokeW: 26, glow: 8 };
    let o = applyPreset(arrow, "draw", 0, W, H, 3);
    o = setKey(o, "x", 1, cx, "inOut"); o = setKey(o, "x", 1.3, cx + 40, "inOut"); o = setKey(o, "x", 1.6, cx, "inOut"); o = setKey(o, "x", 1.9, cx + 40, "inOut"); o = setKey(o, "x", 2.2, cx, "inOut");
    a.objects = [o];
  } else if (id === "heart") {
    const heart = { ...newObject("heart", cx, cy, S * 0.4, S * 0.36, "#ff2d55"), gradient: "#ff7aa2", glow: 10 };
    a.objects = [applyPreset(applyPreset(applyPreset(heart, "pop", 0, W, H, 3), "pulse", 0.6, W, H, 3), "pulse", 1.8, W, H, 3)];
  } else if (id === "check") {
    const circle = { ...newObject("ellipse", cx, cy, S * 0.42, S * 0.42, "#2ecc71"), shadow: true };
    const check = { ...newObject("check", cx, cy, S * 0.24, S * 0.24, "#ffffff"), strokeW: 30 };
    a.objects = [applyPreset(circle, "pop", 0, W, H, 3), applyPreset(check, "draw", 0.35, W, H, 3)];
    a.objects[1] = { ...a.objects[1], tracks: { ...a.objects[1].tracks, draw: [{ t: 0.35, v: 0, ease: "out" }, { t: 0.9, v: 1, ease: "out" }] } };
  } else if (id === "sub") {
    const btn = { ...newObject("rect", cx, H * 0.78, S * 0.62, S * 0.15, "#ff0033"), name: "Bouton", radius: 40, shadow: true };
    const txt = { ...newObject("text", cx, H * 0.78, S * 0.5, S * 0.065), text: "S'ABONNER 🔔" };
    let b = applyPreset(btn, "slideUp", 0, W, H, 3);
    b = setKey(b, "fill", 1.4, "#ff0033", "hold"); b = setKey(b, "fill", 1.5, "#555555");
    let tx = applyPreset(txt, "slideUp", 0, W, H, 3);
    tx = { ...tx, tracks: { ...tx.tracks } };
    const done = { ...newObject("text", cx, H * 0.78, S * 0.5, S * 0.065), text: "ABONNÉ ✓", base: { ...newObject("text", cx, H * 0.78, 1, 1).base, opacity: 0 } };
    tx = setKey(tx, "opacity", 1.4, 1, "linear"); tx = setKey(tx, "opacity", 1.5, 0);
    const d2 = setKey(setKey(done, "opacity", 1.4, 0, "linear"), "opacity", 1.5, 1);
    const hand = { ...newObject("ellipse", cx + S * 0.45, H * 0.95, S * 0.07, S * 0.07, "#ffffff"), name: "Clic", shadow: true };
    let hd = setKey(setKey(hand, "x", 0.6, cx + S * 0.45, "inOut"), "x", 1.3, cx + S * 0.12);
    hd = setKey(setKey(hd, "y", 0.6, H * 0.95, "inOut"), "y", 1.3, H * 0.8);
    hd = setKey(setKey(setKey(hd, "scale", 1.3, 1, "out"), "scale", 1.4, 0.7, "out"), "scale", 1.55, 1);
    hd = setKey(setKey(hd, "opacity", 2.2, 1, "linear"), "opacity", 2.6, 0);
    a.objects = [b, tx, d2, hd];
  }
  return a;
}