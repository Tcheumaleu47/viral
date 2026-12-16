// Squelette 2D des combattants : poses, cinématique et dessin (héros plat ou bonhomme bâton).
// Unités « monde » : mètres, y vers le haut, sol en y = 0. Un combattant mesure environ 1,8 m.

export type Style = "hero" | "stick";
export type HairStyle = "short" | "swoop" | "spiky" | "long" | "bald" | "slick";
export type Weapon = "none" | "gun" | "sword";

export interface Fighter {
  name: string;
  style: Style;
  suit: string; // costume (ou couleur du bonhomme)
  accent: string; // gants, bottes, ceinture
  cape: string; // "none" = sans cape
  capeInner: string;
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  emblem: boolean;
  weapon: Weapon;
  powers: { fly: boolean; laser: boolean };
  // Tenue (style « héros ») : costume, ou vêtements de tous les jours
  outfit?: Outfit;
  top?: string; // haut (t-shirt, sweat, kimono, débardeur)
  pants?: string; // pantalon ou short
  shoes?: string; // chaussures
}

export type Outfit = "suit" | "tshirt" | "hoodie" | "gi" | "boxer" | "tank";
export const OUTFITS: { id: Outfit; label: string }[] = [
  { id: "suit", label: "Costume" },
  { id: "tshirt", label: "T-shirt" },
  { id: "hoodie", label: "Sweat" },
  { id: "tank", label: "Débardeur" },
  { id: "gi", label: "Kimono" },
  { id: "boxer", label: "Boxe" },
];

// Ce que porte chaque partie du corps selon la tenue
function outfitLook(f: Fighter) {
  const o = f.outfit ?? "suit";
  const top = f.top ?? f.suit, pants = f.pants ?? f.suit, shoes = f.shoes ?? f.accent;
  switch (o) {
    case "tshirt": return { torso: top, sleeve: top, sleeveLen: 0.55, glove: null, legs: pants, shortsLen: 1, foot: shoes, footLen: 0.2, belt: null, emblem: false };
    case "hoodie": return { torso: top, sleeve: top, sleeveLen: 1.08, glove: null, legs: pants, shortsLen: 1, foot: shoes, footLen: 0.2, belt: null, emblem: false };
    case "tank": return { torso: top, sleeve: top, sleeveLen: 0, glove: null, legs: pants, shortsLen: 1, foot: shoes, footLen: 0.2, belt: null, emblem: false };
    case "gi": return { torso: top, sleeve: top, sleeveLen: 0.9, glove: null, legs: pants, shortsLen: 0.93, foot: f.skin, footLen: 0.12, belt: f.accent, emblem: false };
    case "boxer": return { torso: f.skin, sleeve: f.skin, sleeveLen: 0, glove: f.accent, legs: pants, shortsLen: 0.4, foot: shoes, footLen: 0.22, belt: shade(pants, 0.3), emblem: false };
    default: return { torso: f.suit, sleeve: f.suit, sleeveLen: 1, glove: f.accent, legs: f.suit, shortsLen: 1, foot: f.accent, footLen: 0.58, belt: f.accent, emblem: f.emblem };
  }
}

// Une pose : angles en degrés (le personnage regarde vers la droite).
// lean = buste penché en avant ; bras [épaule, coude] : 0 = le long du corps, 90 = devant, 180 = en l'air ;
// jambes [hanche, genou] : 0 = droit vers le bas, + = en avant ; genou négatif = plié normalement.
export interface Pose {
  lean: number;
  head: number;
  aF: [number, number];
  aB: [number, number];
  lF: [number, number];
  lB: [number, number];
}

const P = (lean: number, head: number, aF: [number, number], aB: [number, number], lF: [number, number], lB: [number, number]): Pose => ({ lean, head, aF, aB, lF, lB });

export const POSES: Record<string, Pose> = {
  // garde de combat : genoux fléchis, poings devant le visage
  idle: P(10, 0, [52, 112], [38, 118], [26, -26], [-22, -16]),
  idle2: P(8, 2, [48, 116], [34, 120], [24, -28], [-20, -18]),
  run: P(18, 6, [20, 80], [20, 80], [10, -30], [10, -30]),
  run1: P(22, 6, [-45, 75], [70, 85], [45, -25], [-40, -75]),
  run2: P(22, 6, [70, 85], [-45, 75], [-40, -75], [45, -25]),
  dash: P(38, 10, [96, 6], [-60, 40], [25, -35], [-55, -60]),
  wind: P(-6, 0, [20, 128], [-30, 118], [28, -30], [-24, -18]),
  punch: P(24, 4, [130, 0], [-12, 124], [44, -24], [-40, -2]),
  punch2: P(24, 4, [-12, 124], [130, 0], [44, -24], [-40, -2]),
  kick: P(-26, -6, [55, 70], [-45, 40], [102, -4], [-8, -14]),
  crouch: P(30, 10, [55, 95], [35, 105], [70, -115], [-10, -105]),
  uppercut: P(6, -14, [140, 8], [-20, 110], [24, -24], [-30, -40]),
  block: P(-6, 8, [105, 150], [85, 155], [26, -20], [-26, -14]),
  hit: P(-30, -30, [-20, 40], [50, 40], [20, -12], [-26, -14]),
  hitBody: P(44, 24, [15, 60], [5, 70], [14, -28], [-20, -32]),
  knock: P(-48, -30, [140, 25], [115, 35], [35, -45], [12, -35]),
  down: P(0, -8, [165, -10], [150, 5], [6, 0], [-4, -12]),
  kneel: P(22, 8, [35, 45], [22, 35], [85, -95], [-35, -115]),
  fly: P(0, 18, [175, 0], [12, 10], [2, 0], [-6, -8]),
  hover: P(2, 0, [22, 25], [16, 30], [6, -14], [-6, -24]),
  laser: P(-6, 12, [38, 70], [24, 70], [22, -10], [-22, -10]),
  raise: P(-14, -8, [172, 25], [168, 30], [18, -8], [-18, -8]),
  slam: P(32, 18, [95, 0], [90, 0], [30, -20], [-25, -35]),
  victory: P(-2, -6, [172, 8], [12, 35], [12, 0], [-12, 0]),
  proud: P(-4, -8, [32, -115], [30, -115], [12, 0], [-12, 0]),
  aim: P(4, 2, [90, 0], [82, 18], [22, -10], [-26, -10]),
  dodge: P(-42, -20, [60, 95], [30, 95], [38, -22], [-12, -60]),
  jump: P(12, 4, [135, 40], [-30, 30], [55, -95], [-10, -85]),
  land: P(28, 10, [50, 70], [-20, 50], [62, -110], [-15, -100]),
  slash: P(24, 4, [120, -20], [30, 100], [32, -12], [-34, -6]),
  slashWind: P(-6, 0, [-60, 60], [60, 90], [22, -18], [-26, -12]),
  // techniques spéciales
  charge: P(6, 10, [-22, 118], [-28, 116], [34, -46], [-34, -40]),
  ballCharge: P(4, 6, [-30, 100], [-38, 104], [44, -36], [-44, -10]),
  release: P(20, 6, [90, 0], [84, 4], [46, -26], [-44, -2]),
  spinKick: P(-14, -4, [100, 10], [-80, 10], [100, -2], [-25, -70]),
  airKick: P(-30, -10, [60, 60], [-60, 50], [95, 0], [40, -100]),
  tuck: P(30, 12, [70, 110], [60, 115], [95, -130], [80, -125]),
  // pas de rattrapage après un coup : une jambe recule pour garder l'équilibre
  stagger: P(-18, -14, [35, 85], [12, 75], [12, -22], [-46, -30]),
  grab: P(20, 6, [82, 28], [74, 34], [40, -32], [-36, -12]),
};

export const SEG = { torso: 0.54, neck: 0.06, head: 0.135, upper: 0.3, fore: 0.28, thigh: 0.45, shin: 0.45 };

const rad = (d: number) => (d * Math.PI) / 180;
// direction d'un segment : angle compté depuis le bas, positif vers l'avant
const dir = (a: number): [number, number] => [Math.sin(rad(a)), -Math.cos(rad(a))];
const add = (p: [number, number], d: [number, number], l: number): [number, number] => [p[0] + d[0] * l, p[1] + d[1] * l];

export function mixPose(a: Pose, b: Pose, k: number): Pose {
  const m = (x: number, y: number) => x + (y - x) * k;
  const m2 = (x: [number, number], y: [number, number]): [number, number] => [m(x[0], y[0]), m(x[1], y[1])];
  return { lean: m(a.lean, b.lean), head: m(a.head, b.head), aF: m2(a.aF, b.aF), aB: m2(a.aB, b.aB), lF: m2(a.lF, b.lF), lB: m2(a.lB, b.lB) };
}

export interface Joints {
  hip: [number, number];
  neck: [number, number];
  shoulder: [number, number];
  head: [number, number];
  elbowF: [number, number]; handF: [number, number];
  elbowB: [number, number]; handB: [number, number];
  kneeF: [number, number]; footF: [number, number];
  kneeB: [number, number]; footB: [number, number];
  armFAbs: [number, number]; armBAbs: [number, number];
}

// Cinématique : positions des articulations (hanche en 0,0, regard vers la droite, sans rotation)
export function solve(p: Pose): Joints {
  const hip: [number, number] = [0, 0];
  const up = dir(180 - p.lean);
  const neck = add(hip, up, SEG.torso);
  const shoulder = add(hip, up, SEG.torso - 0.05);
  const head = add(neck, dir(180 - p.lean - p.head), SEG.neck + SEG.head);
  const arm = (a: [number, number]) => {
    const u = -p.lean + a[0];
    const l = u + a[1];
    const e = add(shoulder, dir(u), SEG.upper);
    return { e, h: add(e, dir(l), SEG.fore), abs: [u, l] as [number, number] };
  };
  const leg = (a: [number, number]) => {
    const k = add(hip, dir(a[0]), SEG.thigh);
    return { k, f: add(k, dir(a[0] + a[1]), SEG.shin) };
  };
  const F = arm(p.aF), B = arm(p.aB), LF = leg(p.lF), LB = leg(p.lB);
  return { hip, neck, shoulder, head, elbowF: F.e, handF: F.h, elbowB: B.e, handB: B.h, kneeF: LF.k, footF: LF.f, kneeB: LB.k, footB: LB.f, armFAbs: F.abs, armBAbs: B.abs };
}

// Pose placée dans le monde : rotation autour du centre du buste (pas autour des pieds),
// pieds posés au sol quand le corps est droit, corps posé à plat quand il est couché.
export function placeJoints(st: { y: number; rot: number; face: number; pose: Pose }) {
  const raw = solve(st.pose);
  const piv: [number, number] = [raw.hip[0] + (raw.neck[0] - raw.hip[0]) * 0.4, raw.hip[1] + (raw.neck[1] - raw.hip[1]) * 0.4];
  const c = Math.cos(rad(-st.rot)), sn = Math.sin(rad(-st.rot));
  const T = (p: [number, number]): [number, number] => {
    const dx = p[0] - piv[0], dy = p[1] - piv[1];
    return [(piv[0] + dx * c - dy * sn) * st.face, piv[1] + dx * sn + dy * c];
  };
  const j = {} as Joints;
  for (const k of Object.keys(raw) as (keyof Joints)[]) {
    if (k === "armFAbs" || k === "armBAbs") j[k] = raw[k];
    else j[k] = T(raw[k] as [number, number]);
  }
  const standLow = Math.min(raw.footF[1], raw.footB[1], raw.kneeF[1] - 0.06, raw.kneeB[1] - 0.06);
  const lowR = Math.min(j.footF[1], j.footB[1], j.handF[1], j.handB[1], j.kneeF[1], j.kneeB[1], j.head[1] - SEG.head, j.hip[1] - 0.12, j.neck[1] - 0.12);
  const baseStand = st.y - standLow, baseLow = st.y - lowR;
  const r = (((st.rot % 360) + 540) % 360) - 180;
  const w = Math.abs(r) >= 90 ? 1 : Math.min(1, Math.abs(Math.sin(rad(r))) * 1.3);
  const g = Math.max(0, Math.min(1, 1 - st.y / 0.6)); // près du sol seulement
  let base = baseStand + (baseLow - baseStand) * w * g;
  base += g * Math.max(0, baseLow - base); // jamais sous le sol
  return { j, base };
}

// Ancienne fonction, gardée pour compatibilité
export function transformJoints(j: Joints, rot: number, face: number) {
  const c = Math.cos(rad(-rot)), s = Math.sin(rad(-rot));
  const T = (p: [number, number]): [number, number] => {
    const x = p[0] * c - p[1] * s, y = p[0] * s + p[1] * c;
    return [x * face, y];
  };
  const out = {} as Joints;
  for (const k of Object.keys(j) as (keyof Joints)[]) {
    if (k === "armFAbs" || k === "armBAbs") out[k] = j[k];
    else out[k] = T(j[k] as [number, number]);
  }
  const low = Math.min(out.footF[1], out.footB[1], out.handF[1], out.handB[1], out.kneeF[1], out.kneeB[1], out.head[1] - SEG.head, out.hip[1] - 0.12, out.neck[1] - 0.12);
  return { j: out, low };
}

export interface FighterState {
  x: number;
  y: number; // hauteur du point le plus bas au-dessus du sol
  rot: number;
  face: number;
  pose: Pose;
  vx: number; // vitesse (pour la cape)
  vy: number;
  glowEyes: boolean;
  scale: number;
  op?: number; // 1 = visible, 0 = disparu (téléportation)
  cvx?: number; // vitesse lissée (la cape suit avec du retard)
  cvy?: number;
}

const shade = (hex: string, k: number) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))));
  return "#" + ch.map((v) => v.toString(16).padStart(2, "0")).join("");
};

// Dessin d'un combattant. toScreen convertit un point du monde en pixels ; s = pixels par mètre.
export function drawFighter(f: Fighter, st: FighterState, toScreen: (x: number, y: number) => [number, number], s: number, time: number, opacity = 1): string {
  const { j, base } = placeJoints(st);
  const ox = st.x, oy = base; // la hanche dans le monde
  const P = (p: [number, number]) => {
    const q = toScreen(ox + p[0] * st.scale, oy + p[1] * st.scale);
    return `${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
  };
  const W = (w: number) => (w * s * st.scale).toFixed(1);
  const seg = (a: [number, number], b: [number, number], w: number, col: string) => `<path d="M${P(a)} L${P(b)}" stroke="${col}" stroke-width="${W(w)}" stroke-linecap="round"/>`;
  const limb = (a: [number, number], b: [number, number], c: [number, number], w: number, col: string) => `<path d="M${P(a)} L${P(b)} L${P(c)}" fill="none" stroke="${col}" stroke-width="${W(w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const lerp = (a: [number, number], b: [number, number], k: number): [number, number] => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  const headC = toScreen(ox + j.head[0] * st.scale, oy + j.head[1] * st.scale);
  const hr = SEG.head * s * st.scale;
  let out = "";

  // Arme tenue dans la main, dans l'axe de l'avant-bras
  const weapon = (hand: [number, number], abs: number) => {
    if (f.weapon === "none") return "";
    const d = dir(abs - st.rot);
    const dd: [number, number] = [d[0] * st.face, d[1]];
    if (f.weapon === "gun") {
      const tip: [number, number] = [hand[0] + dd[0] * 0.22, hand[1] + dd[1] * 0.22];
      const grip: [number, number] = [hand[0], hand[1] - 0.08];
      return seg(hand, tip, 0.075, "#151515") + seg(hand, grip, 0.06, "#151515");
    }
    const tip: [number, number] = [hand[0] + dd[0] * 0.9, hand[1] + dd[1] * 0.9];
    return seg(hand, tip, 0.045, "#dfe4ea") + seg([hand[0] - dd[0] * 0.05, hand[1] - dd[1] * 0.05], [hand[0] + dd[0] * 0.1, hand[1] + dd[1] * 0.1], 0.075, "#3b2f2a");
  };

  if (f.style === "stick") {
    const c = f.suit;
    const back = shade(c, c === "#111111" || c === "#000000" ? 0.18 : -0.25);
    const w = 0.085;
    out += limb(j.shoulder, j.elbowB, j.handB, w, back);
    out += limb(j.hip, j.kneeB, j.footB, w * 1.05, back);
    out += seg(j.hip, j.neck, w * 1.15, c);
    out += limb(j.hip, j.kneeF, j.footF, w * 1.05, c);
    out += `<circle cx="${headC[0].toFixed(1)}" cy="${headC[1].toFixed(1)}" r="${(hr * 0.95).toFixed(1)}" fill="${c}"/>`;
    if (st.glowEyes) out += eyes(headC, hr, st.face, s * st.scale);
    out += limb(j.shoulder, j.elbowF, j.handF, w, c);
    out += weapon(j.handF, j.armFAbs[1]);
    return `<g opacity="${opacity}">${out}</g>`;
  }

  // ---------- Héros plat ----------
  const look = outfitLook(f);
  const suit = look.torso, acc = f.accent;
  const dk = (c: string) => shade(c, -0.22);
  // Cape (derrière le corps), qui flotte selon la vitesse
  if (f.cape !== "none") {
    const cvx = st.cvx ?? st.vx, cvy = st.cvy ?? st.vy;
    const sp = Math.min(1, Math.hypot(cvx, cvy) / 8);
    const trail = Math.atan2(-cvy, -cvx || -st.face * 0.0001);
    // au repos, la cape tombe le long du dos (suit l'inclinaison du corps)
    const restA = Math.atan2(j.hip[1] - j.neck[1], j.hip[0] - j.neck[0]) - st.face * 0.22;
    const ang = sp > 0.05 ? restA + (trail - restA) * sp : restA;
    const len = 1.0 + sp * 0.12, wav = Math.sin(time * (7 + sp * 9)) * (0.05 + sp * 0.15) + Math.sin(time * 3.1) * 0.03;
    const sh = j.shoulder;
    const perp = [Math.cos(ang + Math.PI / 2), Math.sin(ang + Math.PI / 2)];
    const tipC: [number, number] = [sh[0] + Math.cos(ang) * len, sh[1] + Math.sin(ang) * len];
    const L1: [number, number] = [sh[0] + perp[0] * 0.13, sh[1] + perp[1] * 0.13];
    const R1: [number, number] = [sh[0] - perp[0] * 0.13, sh[1] - perp[1] * 0.13];
    const L2: [number, number] = [tipC[0] + perp[0] * (0.3 + wav), tipC[1] + perp[1] * (0.3 + wav)];
    const R2: [number, number] = [tipC[0] - perp[0] * (0.26 - wav), tipC[1] - perp[1] * (0.26 - wav)];
    const mid: [number, number] = [tipC[0] + Math.cos(ang) * 0.06 + perp[0] * wav * 2, tipC[1] + Math.sin(ang) * 0.06 + perp[1] * wav * 2];
    out += `<path d="M${P(L1)} L${P(L2)} Q${P(mid)} ${P(R2)} L${P(R1)} Z" fill="${f.cape}" stroke="${f.cape}" stroke-width="${W(0.04)}" stroke-linejoin="round"/>`;
    if (f.capeInner && f.capeInner !== f.cape) {
      const a1 = lerp(L1, R1, 0.35), a2 = lerp(L1, R1, 0.65), b1 = lerp(L2, R2, 0.35), b2 = lerp(L2, R2, 0.62);
      out += `<path d="M${P(a1)} L${P(b1)} L${P(b2)} L${P(a2)} Z" fill="${f.capeInner}"/>`;
    }
  }
  // Bras et jambe arrière
  // Bras : peau, manche (courte ou longue), gant ou poing nu
  const arm = (sh: [number, number], el: [number, number], h: [number, number], back: boolean) => {
    const c = (x: string) => (back ? dk(x) : x);
    let a = "";
    if (look.sleeveLen >= 1) a += limb(sh, el, h, 0.12, c(look.sleeve));
    else {
      a += limb(sh, el, h, 0.105, c(f.skin));
      if (look.sleeveLen > 0) {
        // manche : du haut de l'épaule jusqu'à une partie du bras (sur le bras plié, suit le coude)
        const L = look.sleeveLen * 2;
        a += L <= 1 ? seg(sh, lerp(sh, el, L), 0.135, c(look.sleeve)) : limb(sh, el, lerp(el, h, L - 1), 0.135, c(look.sleeve));
      }
    }
    if (look.glove) a += seg(lerp(el, h, look.sleeveLen >= 1 ? 0.5 : 0.72), h, look.sleeveLen >= 1 ? 0.14 : 0.19, c(look.glove));
    else a += seg(lerp(el, h, 0.86), h, 0.115, c(f.skin));
    return a;
  };
  // Jambes : pantalon ou short, chaussures, bottes ou pieds nus
  const leg = (hp: [number, number], kn: [number, number], ft: [number, number], back: boolean) => {
    const c = (x: string) => (back ? dk(x) : x);
    let l = "";
    if (look.shortsLen >= 0.9) l += limb(hp, kn, ft, 0.15, c(look.legs));
    else {
      l += limb(hp, kn, ft, 0.12, c(f.skin));
      l += seg(hp, lerp(hp, kn, look.shortsLen * 1.6), 0.19, c(look.legs));
    }
    l += seg(lerp(kn, ft, 1 - look.footLen), [ft[0] + (ft[0] - kn[0]) * 0.06, ft[1] + (ft[1] - kn[1]) * 0.06], look.footLen > 0.4 ? 0.165 : 0.15, c(look.foot));
    return l;
  };
  out += arm(j.shoulder, j.elbowB, j.handB, true);
  out += weapon(j.handB, j.armBAbs[1]).replace(/^$/, "");
  out += leg(j.hip, j.kneeB, j.footB, true);
  // Buste : épaules arrondies, poitrine large, taille fine
  const ax = j.neck[0] - j.hip[0], ay = j.neck[1] - j.hip[1];
  const al = Math.hypot(ax, ay) || 1;
  const nx = -ay / al, ny = ax / al;
  const TP = (t: number, w: number): [number, number] => {
    const c = lerp(j.shoulder, j.hip, t);
    return [c[0] + nx * w, c[1] + ny * w];
  };
  out += `<path d="M${P(TP(0, -0.16))} Q${P(TP(-0.09, 0))} ${P(TP(0, 0.16))} Q${P(TP(0.05, 0.24))} ${P(TP(0.3, 0.2))} Q${P(TP(0.6, 0.12))} ${P(TP(0.8, 0.125))} L${P(TP(1.02, 0.14))} L${P(TP(1.02, -0.14))} L${P(TP(0.8, -0.125))} Q${P(TP(0.6, -0.12))} ${P(TP(0.3, -0.2))} Q${P(TP(0.05, -0.24))} ${P(TP(0, -0.16))} Z" fill="${suit}" stroke="${suit}" stroke-width="${W(0.04)}" stroke-linejoin="round"/>`;
  const h1 = TP(0.92, 0.15), h2 = TP(0.92, -0.15);
  if (f.outfit === "hoodie") out += `<path d="M${P(TP(0.02, -0.05))} Q${P(TP(-0.12, 0.02))} ${P(TP(0.05, 0.16))}" fill="none" stroke="${dk(suit)}" stroke-width="${W(0.05)}" stroke-linecap="round"/>`; // capuche
  if (f.outfit === "tank") out += `<path d="M${P(TP(0, 0.05))} Q${P(TP(0.18, 0))} ${P(TP(0, -0.05))}" fill="${f.skin}"/>`; // encolure
  if (f.outfit === "gi") out += seg(TP(0.02, 0.1), TP(0.55, -0.06), 0.035, dk(suit)); // croisement du kimono
  if (look.belt) out += seg(h1, h2, 0.065, look.belt); // ceinture
  if (look.emblem) {
    const c = lerp(j.shoulder, j.hip, 0.3);
    const q = toScreen(ox + c[0] * st.scale, oy + c[1] * st.scale);
    out += `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="${(0.075 * s * st.scale).toFixed(1)}" fill="${acc}"/><circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="${(0.04 * s * st.scale).toFixed(1)}" fill="${suit}"/>`;
  }
  // Jambe avant, tête, bras avant
  out += leg(j.hip, j.kneeF, j.footF, false);
  out += seg(j.neck, lerp(j.neck, j.head, 0.4), 0.09, f.skin);
  out += head(f, headC, hr, st.face, st.rot + 0, j);
  if (st.glowEyes) out += eyes(headC, hr, st.face, s * st.scale);
  out += arm(j.shoulder, j.elbowF, j.handF, false);
  out += weapon(j.handF, j.armFAbs[1]);
  return `<g opacity="${opacity}">${out}</g>`;
}

// Tête sans visage + cheveux (comme dans les animations TikTok)
function head(f: Fighter, c: [number, number], r: number, face: number, _rot: number, j: Joints): string {
  void _rot;
  const n = (v: number) => v.toFixed(1);
  const ang = Math.atan2(-(j.head[1] - j.neck[1]), j.head[0] - j.neck[0]); // direction cou → tête (écran)
  const ux = Math.cos(ang), uy = Math.sin(ang); // vers le haut de la tête
  const px = -uy, py = ux; // perpendiculaire
  const fx = face; // l'avant de la tête
  let out = `<circle cx="${n(c[0])}" cy="${n(c[1])}" r="${n(r)}" fill="${f.skin}"/>`;
  // Point sur le contour de la tête : θ = 0 en haut, + vers l'avant ; R en rayons
  const C = (th: number, R: number) => {
    const t = (th * Math.PI) / 180;
    const vx = ux * Math.cos(t) + px * fx * Math.sin(t), vy = uy * Math.cos(t) + py * fx * Math.sin(t);
    return `${n(c[0] + vx * R * r)} ${n(c[1] + vy * R * r)}`;
  };
  const arc = (a: number, b: number, R: number) => {
    const pts: string[] = [];
    for (let i = 0; i <= 14; i++) pts.push(C(a + ((b - a) * i) / 14, R));
    return pts.join(" L");
  };
  const shape = (d: string) => `<path d="M${d} Z" fill="${f.hair}" stroke="${f.hair}" stroke-width="${n(r * 0.06)}" stroke-linejoin="round"/>`;
  switch (f.hairStyle) {
    case "short":
      out += shape(`${arc(-118, 62, 1.08)} L${C(62, 0.78)} L${C(25, 0.74)} L${C(-40, 0.62)} L${C(-100, 0.82)}`);
      break;
    case "slick":
      out += shape(`${arc(-112, 48, 1.08)} L${C(45, 0.86)} L${C(0, 0.7)} L${C(-60, 0.66)} L${C(-105, 0.86)}`);
      break;
    case "swoop":
      out += shape(`${arc(-120, 70, 1.1)} L${C(88, 1.18)} L${C(78, 0.84)} L${C(40, 0.78)} L${C(-30, 0.62)} L${C(-105, 0.84)}`);
      break;
    case "spiky": {
      const pts: string[] = [];
      for (let i = 0; i <= 8; i++) { const th = -110 + i * 22; pts.push(C(th, i % 2 ? 1.0 : 1.5)); }
      out += shape(`${pts.join(" L")} L${C(66, 0.8)} L${C(20, 0.72)} L${C(-50, 0.62)} L${C(-105, 0.85)}`);
      break;
    }
    case "long":
      out += shape(`${arc(-175, 58, 1.1)} L${C(58, 0.8)} L${C(20, 0.74)} L${C(-60, 0.66)} L${C(-130, 0.9)} L${C(-160, 2.1)} L${C(-178, 2.2)}`);
      break;
    case "bald":
      break;
  }
  return out;
}

function eyes(c: [number, number], r: number, face: number, s: number) {
  const x = c[0] + face * r * 0.55, y = c[1] - r * 0.1;
  return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(r * 0.32).toFixed(1)}" fill="#ff3030" opacity="0.55"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(r * 0.14).toFixed(1)}" fill="#fff"/>` + `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(0.05 * s).toFixed(1)}" fill="none"/>`;
}

// Position de la tête (yeux) dans le monde, pour les lasers
export function eyePoint(st: FighterState): [number, number] {
  const { j, base } = placeJoints(st);
  return [st.x + (j.head[0] + st.face * 0.06) * st.scale, base + j.head[1] * st.scale];
}
export function handPoint(st: FighterState, front = true): [number, number] {
  const { j, base } = placeJoints(st);
  const h = front ? j.handF : j.handB;
  return [st.x + h[0] * st.scale, base + h[1] * st.scale];
}
export function bodyPoint(st: FighterState, k: number): [number, number] {
  const { j, base } = placeJoints(st);
  return [st.x + (j.hip[0] + (j.neck[0] - j.hip[0]) * k) * st.scale, base + (j.hip[1] + (j.neck[1] - j.hip[1]) * k) * st.scale];
}
// Milieu des deux mains (boule d'énergie)
export function handsPoint(st: FighterState): [number, number] {
  const { j, base } = placeJoints(st);
  return [st.x + ((j.handF[0] + j.handB[0]) / 2) * st.scale, base + ((j.handF[1] + j.handB[1]) / 2) * st.scale];
}

// Mains et pieds dans le monde (traînées de mouvement), avec la hanche comme repère
export function extremities(st: FighterState) {
  const { j, base } = placeJoints(st);
  const W = (p: [number, number]): [number, number] => [st.x + p[0] * st.scale, base + p[1] * st.scale];
  return { hip: W(j.hip), handF: W(j.handF), handB: W(j.handB), footF: W(j.footF), footB: W(j.footB) };
}
export function limbColors(f: Fighter) {
  if (f.style === "stick") return { front: f.suit, back: shade(f.suit, f.suit === "#111111" || f.suit === "#000000" ? 0.18 : -0.25), width: 0.085 };
  const look = outfitLook(f);
  const hand = look.glove ?? f.skin;
  return { front: hand, back: shade(hand, -0.22), width: 0.14 };
}

// Couleur de l'aura des techniques spéciales
export function auraColor(f: Fighter): string {
  if (f.style === "hero") return f.accent;
  const m = /^#?([0-9a-f]{6})$/i.exec(f.suit);
  const n = m ? parseInt(m[1], 16) : 0;
  const lum = ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11;
  return lum < 70 ? "#7fd6ff" : shade(f.suit, 0.35);
}

export const PRESET_FIGHTERS: { id: string; label: string; f: Fighter }[] = [
  { id: "titan", label: "Titan", f: { name: "Titan", style: "hero", suit: "#e9ecef", accent: "#c0392b", cape: "#c0392b", capeInner: "#c0392b", skin: "#f2c9a0", hair: "#2b2b2b", hairStyle: "short", emblem: true, weapon: "none", powers: { fly: true, laser: false } } },
  { id: "patriote", label: "Patriote", f: { name: "Patriote", style: "hero", suit: "#24365e", accent: "#b3263a", cape: "#b3263a", capeInner: "#f4f4f4", skin: "#f2c9a0", hair: "#d8a45a", hairStyle: "swoop", emblem: false, weapon: "none", powers: { fly: true, laser: true } } },
  { id: "eclair", label: "Éclair", f: { name: "Éclair", style: "hero", suit: "#c0392b", accent: "#f1c40f", cape: "none", capeInner: "#f1c40f", skin: "#e8b58a", hair: "#6b3e1f", hairStyle: "spiky", emblem: true, weapon: "none", powers: { fly: false, laser: false } } },
  { id: "neon", label: "Néon", f: { name: "Néon", style: "hero", suit: "#2d1b4e", accent: "#39ff9c", cape: "#5b2a9e", capeInner: "#39ff9c", skin: "#c68b5f", hair: "#111111", hairStyle: "long", emblem: true, weapon: "none", powers: { fly: true, laser: true } } },
  { id: "ombre", label: "Ombre", f: { name: "Ombre", style: "stick", suit: "#111111", accent: "#111111", cape: "none", capeInner: "#111111", skin: "#111111", hair: "#111111", hairStyle: "bald", emblem: false, weapon: "gun", powers: { fly: false, laser: false } } },
  { id: "gris", label: "Gris", f: { name: "Gris", style: "stick", suit: "#7a7a7a", accent: "#7a7a7a", cape: "none", capeInner: "#7a7a7a", skin: "#7a7a7a", hair: "#7a7a7a", hairStyle: "bald", emblem: false, weapon: "none", powers: { fly: false, laser: false } } },
  { id: "ninja", label: "Ninja", f: { name: "Ninja", style: "stick", suit: "#1c1c2e", accent: "#1c1c2e", cape: "none", capeInner: "#1c1c2e", skin: "#1c1c2e", hair: "#1c1c2e", hairStyle: "bald", emblem: false, weapon: "sword", powers: { fly: false, laser: false } } },
  // Nouveaux héros en costume
  { id: "volt", label: "Volt", f: { name: "Volt", style: "hero", suit: "#1e1e24", accent: "#ffd400", cape: "none", capeInner: "#ffd400", skin: "#d9a066", hair: "#ffd400", hairStyle: "spiky", emblem: true, weapon: "none", powers: { fly: false, laser: true }, outfit: "suit" } },
  { id: "aurore", label: "Aurore", f: { name: "Aurore", style: "hero", suit: "#3b2f8f", accent: "#2ec4b6", cape: "#2ec4b6", capeInner: "#3b2f8f", skin: "#f1c27d", hair: "#e85d75", hairStyle: "long", emblem: true, weapon: "none", powers: { fly: true, laser: false }, outfit: "suit" } },
  { id: "bastion", label: "Bastion", f: { name: "Bastion", style: "hero", suit: "#2f6b3a", accent: "#c9a227", cape: "#4a4a4a", capeInner: "#c9a227", skin: "#8d5524", hair: "#1b1b1b", hairStyle: "bald", emblem: true, weapon: "none", powers: { fly: false, laser: false }, outfit: "suit" } },
  { id: "comete", label: "Comète", f: { name: "Comète", style: "hero", suit: "#e8590c", accent: "#f8f9fa", cape: "#f8f9fa", capeInner: "#e8590c", skin: "#ffe0bd", hair: "#3d2b1f", hairStyle: "swoop", emblem: true, weapon: "none", powers: { fly: true, laser: false }, outfit: "suit" } },
  // Sans costume : vêtements de tous les jours
  { id: "leo", label: "Léo", f: { name: "Léo", style: "hero", suit: "#f1f3f5", accent: "#e03131", cape: "none", capeInner: "#e03131", skin: "#f2c9a0", hair: "#4a2c17", hairStyle: "short", emblem: false, weapon: "none", powers: { fly: false, laser: false }, outfit: "tshirt", top: "#f1f3f5", pants: "#2b4c7e", shoes: "#e03131" } },
  { id: "maya", label: "Maya", f: { name: "Maya", style: "hero", suit: "#868e96", accent: "#f8f9fa", cape: "none", capeInner: "#f8f9fa", skin: "#c68642", hair: "#1b1b1b", hairStyle: "long", emblem: false, weapon: "none", powers: { fly: false, laser: false }, outfit: "hoodie", top: "#868e96", pants: "#212529", shoes: "#f8f9fa" } },
  { id: "kenji", label: "Kenji", f: { name: "Kenji", style: "hero", suit: "#f8f9fa", accent: "#1b1b1b", cape: "none", capeInner: "#1b1b1b", skin: "#f1c27d", hair: "#111111", hairStyle: "slick", emblem: false, weapon: "none", powers: { fly: false, laser: false }, outfit: "gi", top: "#f8f9fa", pants: "#f8f9fa" } },
  { id: "brutus", label: "Brutus", f: { name: "Brutus", style: "hero", suit: "#c92a2a", accent: "#c92a2a", cape: "none", capeInner: "#c92a2a", skin: "#a0673d", hair: "#1b1b1b", hairStyle: "bald", emblem: false, weapon: "none", powers: { fly: false, laser: false }, outfit: "boxer", pants: "#1c3d7a", shoes: "#f1f3f5" } },
  { id: "sam", label: "Sam", f: { name: "Sam", style: "hero", suit: "#212529", accent: "#212529", cape: "none", capeInner: "#212529", skin: "#e0ac69", hair: "#b08d57", hairStyle: "spiky", emblem: false, weapon: "gun", powers: { fly: false, laser: false }, outfit: "tank", top: "#212529", pants: "#5c6b3a", shoes: "#3e2c1c" } },
];