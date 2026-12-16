// Moteur de combat : transforme une liste d'actions en une animation complète
// (mouvements, caméra automatique, effets, ralentis, changements de décor, bruitages).

import { ARENAS, arenaDef, drawArena, type ArenaId } from "./fightArenas";
import { POSES, auraColor, bodyPoint, drawFighter, extremities, eyePoint, handPoint, handsPoint, limbColors, mixPose, type Fighter, type FighterState, type Pose } from "./fightRig";

// ---------------------------------------------------------------- Types

export type ActionKind =
  | "intro" | "dash" | "punch" | "combo" | "kick" | "uppercut" | "smash" | "dodge" | "block"
  | "laser" | "shoot" | "slash" | "flyUp" | "airClash" | "airPunch" | "slam" | "slowmo"
  | "getUp" | "taunt" | "victory" | "arena" | "grab"
  | "sp_rafale" | "sp_tornade" | "sp_dragon" | "sp_fantome" | "sp_onde" | "sp_marteau";

export interface Action {
  id: string;
  kind: ActionKind;
  actor: 0 | 1;
}

export interface FightProject {
  title: string;
  fighters: [Fighter, Fighter];
  arenas: ArenaId[]; // décors au sol, dans l'ordre
  actions: Action[];
  frame: "square" | "wide";
  blood: boolean; // éclaboussures rouges
  trails: boolean; // traînées de vitesse
  sfxVolume: number;
  musicVolume: number;
  musicName: string;
  fps?: 30 | 60; // images par seconde de la vidéo exportée
}

export const ACTIONS: { kind: ActionKind; label: string; icon: string; hint: string; needs?: "fly" | "laser" | "gun" | "sword"; special?: boolean }[] = [
  { kind: "intro", label: "Face à face", icon: "👀", hint: "Les deux combattants se toisent" },
  { kind: "dash", label: "Fonce", icon: "💨", hint: "Charge ultra rapide vers l'adversaire" },
  { kind: "punch", label: "Coup de poing", icon: "👊", hint: "Un coup sec au visage" },
  { kind: "combo", label: "Combo", icon: "🔥", hint: "Enchaînement de 3 coups" },
  { kind: "kick", label: "Coup de pied", icon: "🦵", hint: "Coup de pied dans le ventre" },
  { kind: "uppercut", label: "Uppercut", icon: "⤴️", hint: "Envoie l'adversaire en l'air" },
  { kind: "smash", label: "Projection", icon: "💥", hint: "Énorme coup qui envoie valser" },
  { kind: "grab", label: "Saisie", icon: "🤼", hint: "Attrape l'adversaire, le fait passer par-dessus et l'écrase au sol" },
  { kind: "block", label: "Parade", icon: "🛡️", hint: "L'adversaire bloque le coup" },
  { kind: "dodge", label: "Esquive", icon: "🌀", hint: "L'adversaire esquive" },
  { kind: "laser", label: "Lasers", icon: "🔴", hint: "Rayons laser des yeux", needs: "laser" },
  { kind: "shoot", label: "Tirs", icon: "🔫", hint: "3 tirs au pistolet", needs: "gun" },
  { kind: "slash", label: "Coup d'épée", icon: "🗡️", hint: "Taillade à l'épée", needs: "sword" },
  { kind: "flyUp", label: "Envol", icon: "🚀", hint: "Emmène le combat dans le ciel", needs: "fly" },
  { kind: "airClash", label: "Choc aérien", icon: "⚡", hint: "Collision en plein vol" },
  { kind: "airPunch", label: "Coup en vol", icon: "💫", hint: "Frappe en plein ciel" },
  { kind: "slam", label: "Écrasement", icon: "☄️", hint: "Écrase l'adversaire au sol (cratère)" },
  { kind: "slowmo", label: "Ralenti final", icon: "🎬", hint: "Coup décisif au ralenti" },
  { kind: "getUp", label: "Se relève", icon: "🧍", hint: "Le combattant se relève" },
  { kind: "taunt", label: "Gros plan", icon: "😤", hint: "Gros plan qui défie l'adversaire" },
  { kind: "victory", label: "Victoire", icon: "🏆", hint: "Pose de victoire" },
  { kind: "arena", label: "Change de décor", icon: "🎞️", hint: "Passe au décor suivant" },
  // Techniques spéciales : nom à l'écran, aura, chorégraphie unique
  { kind: "sp_rafale", label: "Rafale éclair", icon: "⚡", hint: "8 coups de poing ultra rapides puis un coup final", special: true },
  { kind: "sp_tornade", label: "Tornade", icon: "🌪️", hint: "Saut en vrille, 3 coups de pied tournoyants", special: true },
  { kind: "sp_dragon", label: "Dragon montant", icon: "🐉", hint: "Uppercut en spirale jusqu'au ciel, chute en cratère", special: true },
  { kind: "sp_fantome", label: "Pas fantôme", icon: "👻", hint: "Se téléporte derrière l'adversaire et frappe", special: true },
  { kind: "sp_onde", label: "Sphère d'énergie", icon: "🔵", hint: "Charge une boule d'énergie et la lance", special: true },
  { kind: "sp_marteau", label: "Marteau céleste", icon: "🔨", hint: "Bond immense et écrasement au sol", special: true },
];
export const SPECIALS = ACTIONS.filter((a) => a.special).map((a) => a.kind);
const SPECIAL_NAMES: Partial<Record<ActionKind, string>> = {
  sp_rafale: "RAFALE ÉCLAIR", sp_tornade: "TORNADE", sp_dragon: "DRAGON MONTANT",
  sp_fantome: "PAS FANTÔME", sp_onde: "SPHÈRE D'ÉNERGIE", sp_marteau: "MARTEAU CÉLESTE",
};

export type Ease = "linear" | "in" | "out" | "inOut" | "back";
const EASE: Record<Ease, (x: number) => number> = {
  linear: (x) => x,
  in: (x) => x * x * x,
  out: (x) => 1 - Math.pow(1 - x, 3),
  inOut: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  back: (x) => 1 + 2.7 * Math.pow(x - 1, 3) + 1.7 * Math.pow(x - 1, 2),
};

interface Key { t: number; x: number; y: number; rot: number; face: number; pose: string; ease: Ease; glow: boolean; op: number }
interface St { x: number; y: number; rot: number; face: number; pose: string; down: boolean; air: boolean; glow: boolean; op: number }

export type FxType = "impact" | "shock" | "dust" | "crater" | "splat" | "sparks" | "laser" | "boom" | "flash" | "rays" | "muzzle" | "tracer" | "arc" | "shake"
  | "puff" | "orb" | "orbCharge" | "swirl" | "focus";
export interface Fx { t: number; type: FxType; x: number; y: number; dur: number; size: number; x2?: number; y2?: number; dir?: number; who?: number; seed: number; arenaSeg: number }
export type SfxKind = "punch" | "heavy" | "whoosh" | "land" | "laser" | "boom" | "shot" | "block" | "slash" | "rise" | "charge" | "zap";
export interface Sfx { t: number; kind: SfxKind; dur?: number }
interface Warp { s0: number; s1: number; speed: number }
interface Hint { t0: number; t1: number; zoom: number; focus?: number }

export interface Timeline {
  keys: [Key[], Key[]];
  fx: Fx[];
  sfx: Sfx[];
  warps: Warp[];
  arenas: { t: number; arena: ArenaId }[];
  hints: Hint[];
  trails: { who: number; t0: number; t1: number; force?: boolean }[];
  auras: { who: number; t0: number; t1: number }[];
  cards: { t: number; dur: number; text: string; sub: string; who: number; tag?: string }[];
  marks: { s: number; v: number; index: number }[];
  storyDur: number;
  videoDur: number;
  cam: { cx: number; cy: number; span: number }[]; // échantillons de caméra (60 / s)
}

// ---------------------------------------------------------------- Construction de la chorégraphie

const CONTACT = 1.25; // le poing touche juste le visage, sans traverser

class Builder {
  T = 0;
  keys: [Key[], Key[]] = [[], []];
  st: [St, St];
  fx: Fx[] = [];
  sfx: Sfx[] = [];
  warps: Warp[] = [];
  arenas: { t: number; arena: ArenaId }[] = [];
  hints: Hint[] = [];
  trails: { who: number; t0: number; t1: number; force?: boolean }[] = [];
  auras: { who: number; t0: number; t1: number }[] = [];
  cards: { t: number; dur: number; text: string; sub: string; who: number; tag?: string }[] = [];
  seg = 0;
  arenaIdx = 0;
  seed = 1;
  p: FightProject;
  constructor(p: FightProject) {
    this.p = p;
    const air = !arenaDef(p.arenas[0] ?? "prairie").ground;
    this.st = [
      { x: -1.9, y: air ? 6 : 0, rot: 0, face: 1, pose: air ? "hover" : "idle", down: false, air, glow: false, op: 1 },
      { x: 1.9, y: air ? 6 : 0, rot: 0, face: -1, pose: air ? "hover" : "idle2", down: false, air, glow: false, op: 1 },
    ];
    this.arenas.push({ t: 0, arena: p.arenas[0] ?? "prairie" });
    this.anchor();
  }
  get F() { return this.p.fighters; }
  rand() { this.seed = (this.seed * 9301 + 49297) % 233280; return this.seed / 233280; }
  key(i: number, dt: number, patch: Partial<St>, ease: Ease = "inOut") {
    const s = { ...this.st[i], ...patch };
    this.st[i] = s;
    this.keys[i].push({ t: this.T + dt, x: s.x, y: s.y, rot: s.rot, face: s.face, pose: s.pose, ease, glow: s.glow, op: s.op });
  }
  anchor() {
    for (const i of [0, 1]) {
      const last = this.keys[i][this.keys[i].length - 1];
      if (!last || last.t < this.T - 0.0001) this.key(i, 0, {});
    }
  }
  wait(d: number) { this.T += d; }
  // Après des tours sur soi-même : même position visuelle, angle ramené entre -180 et 180
  normRot(i: number) {
    const s = this.st[i];
    let r = s.rot % 360;
    if (r > 180) r -= 360;
    if (r <= -180) r += 360;
    if (r === s.rot) return;
    this.anchor();
    const last = this.keys[i][this.keys[i].length - 1];
    this.keys[i].push({ ...last, t: Math.max(last.t, this.T) + 0.0001, rot: r });
    this.st[i] = { ...s, rot: r };
  }
  addFx(dt: number, type: FxType, x: number, y: number, dur: number, size = 1, extra: Partial<Fx> = {}) {
    this.fx.push({ t: this.T + dt, type, x, y, dur, size, seed: this.rand(), arenaSeg: this.seg, ...extra });
  }
  addSfx(dt: number, kind: SfxKind, dur?: number) { this.sfx.push({ t: this.T + dt, kind, dur }); }
  hitstop(len = 0.07) {
    // une fraction de seconde d'histoire jouée très lentement : l'impact « s'arrête » (effet pro)
    this.warps.push({ s0: this.T, s1: this.T + 0.012, speed: 0.012 / len });
    this.T += 0.012;
    this.anchor();
  }
  dirTo(a: number, d: number) { return Math.sign(this.st[d].x - this.st[a].x) || this.st[a].face; }
  faceOff(a: number, d: number) {
    const dir = this.dirTo(a, d);
    if (this.st[a].face !== dir) this.key(a, 0.05, { face: dir });
    if (this.st[d].face !== -dir && !this.st[d].down) this.key(d, 0.05, { face: -dir });
  }
  idlePose(i: number) { return this.st[i].air ? "hover" : i ? "idle2" : "idle"; }
  ground() { return arenaDef(this.arenas[this.arenas.length - 1].arena).ground; }
  head(i: number) { return this.st[i].y + (this.st[i].down ? 0.2 : 1.55); }
  chest(i: number) { return this.st[i].y + (this.st[i].down ? 0.2 : 1.15); }

  // ----- briques
  getUp(i: number) {
    if (!this.st[i].down) return;
    this.anchor();
    this.key(i, 0.3, { pose: "kneel", rot: 0, down: false }, "out");
    this.key(i, 0.65, { pose: this.idlePose(i) }, "inOut");
    this.addFx(0.3, "dust", this.st[i].x, 0, 0.5, 0.6);
    this.wait(0.7);
  }
  approach(a: number, d: number, dist = CONTACT, force?: "run" | "dash") {
    this.anchor();
    const dir = this.dirTo(a, d);
    const target = this.st[d].x - dir * dist;
    const gap = Math.abs(target - this.st[a].x);
    if (gap < 0.15) return;
    const style = force ?? (gap > 2.4 || this.st[a].air ? "dash" : "run");
    this.key(a, 0.04, { face: dir });
    if (style === "dash") {
      const dur = Math.max(0.16, gap / 15);
      this.key(a, 0.06, { pose: this.st[a].air ? "fly" : "dash", rot: this.st[a].air ? 70 : 0 }, "out");
      this.key(a, dur, { x: target, pose: this.st[a].air ? "fly" : "dash" }, "in");
      this.addSfx(0.02, "whoosh");
      if (!this.st[a].air) this.addFx(0.02, "dust", this.st[a].x - dir * dist, 0, 0.45, 0.7);
      this.trails.push({ who: a, t0: this.T, t1: this.T + dur + 0.05 });
      this.wait(dur);
      if (this.st[a].air) this.key(a, 0.06, { rot: 0, pose: "hover" });
    } else {
      const dur = Math.max(0.3, gap / 6.5);
      const x0 = this.st[a].x;
      const lead = Math.min(0.12, dur * 0.3);
      this.key(a, lead, { x: x0 + (target - x0) * (lead / dur), pose: "run" }, "linear");
      this.key(a, dur, { x: target, pose: "run" }, "linear");
      this.wait(dur);
    }
    this.anchor();
  }
  // Coup reçu : la tête part en arrière, le corps recule, une jambe se rattrape, puis retour en garde
  hitReact(d: number, dir: number, push: number, pose: "hit" | "hitBody", dur = 0.22) {
    this.key(d, 0.03, { pose }, "out");
    this.key(d, dur, { x: this.st[d].x + dir * push }, "out");
    this.key(d, dur + 0.14, { pose: this.st[d].air ? "hover" : "stagger", x: this.st[d].x + dir * push * 0.25 }, "inOut");
    this.key(d, dur + 0.45, { pose: this.idlePose(d) }, "inOut");
  }
  // Vol balistique : x avance à vitesse constante, y suit une parabole (gravité)
  arc(i: number, t0: number, dur: number, x1: number, y1: number, apex: number, patch: Partial<St>, n = 12) {
    const s0 = this.st[i];
    const x0 = s0.x, y0 = s0.y, r0 = s0.rot, r1 = patch.rot ?? r0;
    for (let k = 1; k <= n; k++) {
      const f = k / n;
      const y = (1 - f) * y0 + f * y1 + 4 * apex * f * (1 - f);
      this.key(i, t0 + dur * f, { ...patch, x: x0 + (x1 - x0) * f, y, rot: r0 + (r1 - r0) * f }, "linear");
    }
  }
  impact(x: number, y: number, size: number, heavy = false) {
    this.addFx(0, "impact", x, y, heavy ? 0.24 : 0.16, size);
    this.addFx(0, "sparks", x, y, 0.3, size);
    this.addFx(0, "shake", x, y, heavy ? 0.45 : 0.2, heavy ? 1 : 0.4);
    this.addSfx(0, heavy ? "heavy" : "punch");
    if (heavy) this.addFx(0, "shock", x, y, 0.4, size * 0.6);
  }
  splat(d: number, dir: number, y: number) {
    if (!this.p.blood) return;
    this.addFx(0, "splat", this.st[d].x + dir * 0.4, y, 99, 1, { dir });
  }

  // ----- actions
  intro() {
    this.anchor();
    for (const i of [0, 1]) this.key(i, 0.05, { face: i ? -1 : 1 });
    this.hints.push({ t0: this.T, t1: this.T + 1.3, zoom: 1.15 });
    this.key(0, 0.9, { pose: this.idlePose(0) });
    this.key(1, 0.9, { pose: this.idlePose(1) });
    this.wait(0.9);
  }
  punch(a: number, d: number, variant: "punch" | "punch2" = "punch", heavy = false) {
    this.getUp(a); this.getUp(d); this.faceOff(a, d); this.approach(a, d);
    const dir = this.dirTo(a, d);
    this.key(a, 0.1, { pose: "wind" }, "out");
    this.wait(0.1); this.anchor();
    this.key(a, 0.07, { pose: variant, x: this.st[a].x + dir * 0.22 }, "out");
    this.key(d, 0.07, {});
    this.wait(0.07);
    this.impact(this.st[d].x - dir * 0.25, this.head(d) - 0.1, 1, heavy);
    this.splat(d, dir, this.head(d));
    this.hitstop(heavy ? 0.12 : 0.07);
    this.hitReact(d, dir, heavy ? 0.8 : 0.45, "hit");
    this.key(a, 0.12, {});
    this.key(a, 0.34, { pose: this.idlePose(a) }, "inOut");
    this.wait(0.34);
  }
  kick(a: number, d: number) {
    this.getUp(a); this.getUp(d); this.faceOff(a, d); this.approach(a, d, 1.15);
    const dir = this.dirTo(a, d);
    this.key(a, 0.1, { pose: "crouch" }, "out");
    this.wait(0.1); this.anchor();
    this.key(a, 0.08, { pose: "kick" }, "out");
    this.wait(0.08);
    this.impact(this.st[d].x - dir * 0.1, this.chest(d), 1);
    this.splat(d, dir, this.chest(d));
    this.hitstop(0.08);
    this.hitReact(d, dir, 0.7, "hitBody", 0.28);
    this.key(a, 0.13, {});
    this.key(a, 0.36, { pose: this.idlePose(a) });
    this.wait(0.38);
  }
  combo(a: number, d: number) {
    this.cards.push({ t: this.T, dur: 1.2, text: "COMBO ×3", sub: this.F[a].name, who: a, tag: "ENCHAÎNEMENT" });
    this.punch(a, d, "punch");
    this.T -= 0.25; this.anchor();
    this.punch(a, d, "punch2");
    this.T -= 0.2; this.anchor();
    this.kick(a, d);
  }
  uppercut(a: number, d: number) {
    this.getUp(a); this.getUp(d); this.faceOff(a, d); this.approach(a, d, 0.95);
    const dir = this.dirTo(a, d);
    this.key(a, 0.13, { pose: "crouch" }, "out");
    this.wait(0.13); this.anchor();
    this.key(a, 0.08, { pose: "uppercut", y: this.st[a].y + 0.15 }, "out");
    this.wait(0.08);
    this.impact(this.st[d].x - dir * 0.1, this.head(d) - 0.1, 1.2, true);
    this.splat(d, dir, this.head(d));
    this.hitstop(0.12);
    const y0 = this.st[d].y, x0 = this.st[d].x;
    this.key(d, 0.04, { pose: "knock" }, "out");
    this.arc(d, 0.04, 0.88, x0 + dir * 1.7, this.ground() ? 0 : y0 - 0.5, 2.4, { pose: "knock", rot: -450 }, 14);
    this.key(d, 0.95, { pose: "down" }, "out");
    this.key(a, 0.25, { y: this.st[a].y - 0.15 }, "in");
    this.key(a, 0.7, { pose: this.idlePose(a) });
    this.wait(0.95);
    this.normRot(d);
    this.landHit(d);
    if (this.ground()) {
      this.arc(d, 0, 0.26, this.st[d].x + dir * 0.45, 0, 0.22, { pose: "down" }, 8);
      this.key(d, 0.5, { x: this.st[d].x + dir * 0.3 }, "out");
    }
    this.wait(0.5);
  }
  landHit(d: number) {
    if (!this.ground()) return;
    this.st[d].down = true;
    this.addFx(0, "dust", this.st[d].x, 0, 0.7, 1.2);
    this.addFx(0, "shake", this.st[d].x, 0, 0.3, 0.6);
    this.addSfx(0, "land");
  }
  smash(a: number, d: number, slow = false) {
    this.getUp(a); this.getUp(d); this.faceOff(a, d); this.approach(a, d, CONTACT, "dash");
    const dir = this.dirTo(a, d);
    this.key(a, 0.18, { pose: "wind", glow: false }, "out");
    this.wait(0.18); this.anchor();
    if (slow) {
      // tout le coup se joue au ralenti, avec des rayons de lumière
      this.warps.push({ s0: this.T - 0.05, s1: this.T + 0.55, speed: 0.22 });
      this.addFx(-0.05, "rays", this.st[d].x, this.head(d), 0.6, 1);
      this.hints.push({ t0: this.T - 0.1, t1: this.T + 0.6, zoom: 0.55, focus: d });
      this.addSfx(-0.05, "rise", 2.6);
    }
    this.key(a, 0.07, { pose: "punch", x: this.st[a].x + dir * 0.3 }, "out");
    this.key(d, 0.07, {});
    this.wait(0.07);
    this.impact(this.st[d].x - dir * 0.15, this.head(d) - 0.1, 1.6, true);
    this.addFx(0, "flash", 0, 0, 0.18, 1);
    this.splat(d, dir, this.head(d));
    this.hitstop(0.14);
    this.knockAway(a, d, dir, 5.2);
  }
  knockAway(a: number, d: number, dir: number, dist: number) {
    const x0 = this.st[d].x, y0 = this.st[d].y;
    const k = dist / 5.2;
    this.key(d, 0.04, { pose: "knock", rot: -15 }, "out");
    this.trails.push({ who: d, t0: this.T, t1: this.T + 0.55 });
    let end = 1.0;
    if (this.ground()) {
      // vol en parabole, choc au sol, petit rebond, puis glissade qui freine
      const xl = x0 + dir * 4.4 * k, xb = xl + dir * 0.9 * k, xs = xb + dir * 0.75 * k;
      this.arc(d, 0.04, 0.56, xl, 0, 0.75 + y0 * 0.3, { pose: "knock", rot: -100 });
      this.addFx(0.6, "dust", xl, 0, 0.8, 1.5);
      this.addFx(0.6, "shake", xl, 0, 0.35, 0.7);
      this.addSfx(0.6, "land");
      this.arc(d, 0.6, 0.3, xb, 0, 0.28, { pose: "down", rot: -90 }, 8);
      this.addFx(0.9, "dust", xb, 0, 0.6, 0.9);
      this.addSfx(0.9, "land");
      this.key(d, 1.35, { x: xs }, "out");
      this.addFx(0.95, "dust", (xb + xs) / 2, 0, 0.5, 0.6);
      this.st[d].down = true;
      end = 1.4;
    } else {
      this.key(d, 0.45, { x: x0 + dir * 5.2 * k, y: y0 + 0.5, rot: -40 }, "out");
      this.key(d, 0.9, { x: x0 + dir * 7 * k, rot: -360, pose: "hover" }, "out");
    }
    this.key(a, 0.25, {});
    this.key(a, 0.7, { pose: this.idlePose(a) });
    this.wait(end);
    this.normRot(d);
  }
  block(a: number, d: number) {
    this.getUp(a); this.getUp(d); this.faceOff(a, d); this.approach(a, d);
    const dir = this.dirTo(a, d);
    this.key(a, 0.1, { pose: "wind" }, "out");
    this.key(d, 0.1, { pose: "block" }, "out");
    this.wait(0.1); this.anchor();
    this.key(a, 0.07, { pose: "punch" }, "out");
    this.wait(0.07);
    this.addFx(0, "sparks", this.st[d].x - dir * 0.25, this.chest(d) + 0.3, 0.35, 1.3);
    this.addFx(0, "shake", 0, 0, 0.15, 0.3);
    this.addSfx(0, "block");
    this.hitstop(0.06);
    this.key(d, 0.2, { x: this.st[d].x + dir * 0.35 }, "out");
    this.key(d, 0.42, { pose: this.idlePose(d) });
    this.key(a, 0.42, { pose: this.idlePose(a) });
    this.wait(0.42);
  }
  dodge(a: number, d: number) {
    this.getUp(a); this.getUp(d); this.faceOff(a, d); this.approach(a, d);
    const dir = this.dirTo(a, d);
    this.key(a, 0.1, { pose: "wind" }, "out");
    this.wait(0.1); this.anchor();
    this.key(a, 0.08, { pose: "punch", x: this.st[a].x + dir * 0.3 }, "out");
    this.key(d, 0.08, { pose: "dodge", x: this.st[d].x + dir * 0.35 }, "out");
    this.addSfx(0.02, "whoosh");
    this.wait(0.08);
    this.key(d, 0.35, {});
    this.key(a, 0.25, {});
    this.key(d, 0.48, { pose: this.idlePose(d) });
    this.key(a, 0.45, { pose: this.idlePose(a) });
    this.wait(0.46);
  }
  laser(a: number, d: number) {
    this.getUp(a); this.faceOff(a, d);
    const dir = this.dirTo(a, d);
    this.key(a, 0.25, { pose: "laser", glow: true }, "out");
    this.wait(0.25); this.anchor();
    this.addFx(0, "laser", 0, 0, 0.9, 1, { who: a });
    this.addSfx(0, "laser", 0.9);
    this.hints.push({ t0: this.T, t1: this.T + 0.9, zoom: 0.85 });
    if (!this.st[d].down) {
      this.key(d, 0.12, { pose: "block" }, "out");
      this.key(d, 0.75, { x: this.st[d].x + dir * 1.6 }, "linear");
      this.addFx(0.15, "dust", this.st[d].x - dir * 1.2, 0, 0.6, 0.6);
    }
    this.wait(0.9);
    this.key(a, 0.25, { pose: this.idlePose(a), glow: false });
    this.addFx(0, "boom", this.st[d].x, this.chest(d), 0.8, 1.0);
    this.addFx(0, "flash", 0, 0, 0.2, 0.8);
    this.addFx(0, "shake", 0, 0, 0.5, 1);
    this.addSfx(0, "boom");
        this.key(d, 0.04, { pose: "knock" });
    this.key(d, 0.5, { x: this.st[d].x + dir * 1.2, y: this.st[d].y + 0.4, rot: -60 }, "out");
    if (this.ground()) {
      this.key(d, 0.75, { y: 0, rot: -90, pose: "down" }, "in");
      this.st[d].down = true;
      this.addFx(0.75, "dust", this.st[d].x, 0, 0.6, 1);
    } else {
      this.key(d, 0.9, { rot: 0, pose: "hover" });
    }
    this.wait(0.95);
  }
  shoot(a: number, d: number) {
    this.getUp(a); this.faceOff(a, d);
    const dir = this.dirTo(a, d);
    this.key(a, 0.18, { pose: "aim" }, "out");
    this.wait(0.18); this.anchor();
    for (let k = 0; k < 3; k++) {
      this.addFx(0, "muzzle", 0, 0, 0.08, 1, { who: a });
      this.addFx(0, "tracer", 0, 0, 0.06, 1, { who: a, x2: this.st[d].x, y2: this.chest(d) + 0.15 });
      this.addSfx(0, "shot");
      this.addFx(0.03, "sparks", this.st[d].x - dir * 0.1, this.chest(d) + 0.15, 0.25, 0.7);
      if (this.p.blood) this.addFx(0.03, "splat", this.st[d].x + dir * 0.5, this.chest(d) + 0.2, 99, 0.8, { dir });
      this.key(a, 0.05, { rot: -dir * 0 }, "out");
      this.key(d, 0.06, { pose: "hitBody", x: this.st[d].x + dir * 0.18 }, "out");
      this.wait(0.2);
    }
    this.key(d, 0.04, { pose: "knock" });
    if (this.ground()) {
      this.key(d, 0.45, { x: this.st[d].x + dir * 0.8, y: 0, rot: -90, pose: "down" }, "in");
      this.st[d].down = true;
      this.addFx(0.45, "dust", this.st[d].x, 0, 0.5, 0.8);
      this.addSfx(0.45, "land");
    }
    this.key(a, 0.5, { pose: this.idlePose(a) });
    this.wait(0.6);
  }
  slash(a: number, d: number) {
    this.getUp(a); this.getUp(d); this.faceOff(a, d); this.approach(a, d, 1.1, "dash");
    const dir = this.dirTo(a, d);
    this.key(a, 0.12, { pose: "slashWind" }, "out");
    this.wait(0.12); this.anchor();
    this.key(a, 0.07, { pose: "slash", x: this.st[a].x + dir * 0.35 }, "out");
    this.addFx(0.02, "arc", this.st[a].x + dir * 0.6, this.chest(a) + 0.25, 0.22, 1, { dir });
    this.addSfx(0, "slash");
    this.wait(0.07);
    this.impact(this.st[d].x - dir * 0.1, this.chest(d) + 0.2, 1);
    this.splat(d, dir, this.chest(d) + 0.2);
    this.hitstop(0.09);
    this.hitReact(d, dir, 0.7, "hitBody", 0.3);
    this.key(a, 0.5, { pose: this.idlePose(a) });
    this.wait(0.55);
  }
  changeArena(next: ArenaId, air: boolean, positions?: [number, number]) {
    this.addFx(0, "flash", 0, 0, 0.3, 1);
    this.addSfx(0, "whoosh");
    this.seg++;
    this.arenas.push({ t: this.T, arena: next });
    const y = air ? 6 : 0;
    const [x0, x1] = positions ?? [-1.9, 1.9];
    for (const i of [0, 1]) {
      const s = this.st[i];
      const nx = i ? x1 : x0;
      this.keys[i].push({ t: this.T, x: nx, y, rot: 0, face: i ? -1 : 1, pose: air ? "hover" : this.idlePose(i), ease: "linear", glow: false, op: 1 });
      this.st[i] = { ...s, x: nx, y, rot: 0, face: i ? -1 : 1, pose: air ? "hover" : i ? "idle2" : "idle", down: false, air, glow: false, op: 1 };
    }
  }
  nextGroundArena() {
    const list = this.p.arenas.filter((a) => arenaDef(a).ground);
    if (!list.length) return "prairie" as ArenaId;
    this.arenaIdx = (this.arenaIdx + 1) % list.length;
    return list[this.arenaIdx];
  }
  flyUp(a: number, d: number) {
    this.getUp(a); this.faceOff(a, d);
    const cur = this.arenas[this.arenas.length - 1].arena;
    if (this.st[a].air) {
      // déjà dans le ciel : on monte jusque dans l'espace
      if (cur === "espace") return this.airPunch(a, d);
      this.key(a, 0.2, { pose: "fly", rot: 0 }, "out");
      this.key(d, 0.2, { pose: "knock" }, "out");
      this.key(a, 0.55, { y: this.st[a].y + 6 }, "in");
      this.key(d, 0.55, { y: this.st[d].y + 6, rot: -180 }, "in");
      this.addSfx(0.1, "whoosh");
      this.trails.push({ who: a, t0: this.T, t1: this.T + 0.6 }, { who: d, t0: this.T, t1: this.T + 0.6 });
      this.wait(0.55);
      this.changeArena("espace", true);
      this.wait(0.5);
      return;
    }
    // l'attaquant attrape l'adversaire et décolle
    this.approach(a, d, 0.7, "dash");
    const dir = this.dirTo(a, d);
    this.key(a, 0.15, { pose: "crouch" }, "out");
    this.wait(0.15); this.anchor();
    this.impact(this.st[d].x - dir * 0.1, this.chest(d), 1.2, true);
    this.addFx(0, "dust", this.st[a].x, 0, 0.8, 1.6);
    this.addSfx(0, "rise", 0.8);
    this.hitstop(0.08);
    this.key(a, 0.1, { pose: "fly", rot: 0 }, "out");
    this.key(d, 0.1, { pose: "knock", rot: -30 }, "out");
    this.key(a, 0.6, { y: 9 }, "in");
    this.key(d, 0.6, { y: 9.4, rot: -200, x: this.st[d].x + dir * 0.3 }, "in");
    this.trails.push({ who: a, t0: this.T, t1: this.T + 0.65 }, { who: d, t0: this.T, t1: this.T + 0.65 });
    this.wait(0.6);
    this.changeArena("ciel", true, [-2, 2]);
    this.hints.push({ t0: this.T, t1: this.T + 0.8, zoom: 1.2 });
    this.wait(0.6);
  }
  ensureAir(a: number, d: number) {
    if (!this.st[a].air) this.flyUp(this.F[a].powers.fly ? a : d, this.F[a].powers.fly ? d : a);
  }
  airClash(a: number, d: number) {
    this.ensureAir(a, d);
    this.anchor();
    const mid = (this.st[0].x + this.st[1].x) / 2, my = (this.st[0].y + this.st[1].y) / 2;
    const dir = this.dirTo(a, d);
    this.key(a, 0.12, { pose: "fly", rot: 70 }, "out");
    this.key(d, 0.12, { pose: "fly", rot: 70 }, "out");
    this.key(a, 0.42, { x: mid - dir * 0.55, y: my }, "in");
    this.key(d, 0.42, { x: mid + dir * 0.55, y: my }, "in");
    this.trails.push({ who: a, t0: this.T, t1: this.T + 0.45 }, { who: d, t0: this.T, t1: this.T + 0.45 });
    this.addSfx(0.1, "whoosh");
    this.wait(0.42);
    this.impact(mid, my + 1.3, 2, true);
    this.addFx(0, "flash", 0, 0, 0.2, 1);
    this.addFx(0, "shock", mid, my + 1.3, 0.7, 2.2);
    this.hitstop(0.16);
    this.key(a, 0.4, { x: mid - dir * 2.4, y: my + 0.4, rot: -dir * 0, pose: "hover" }, "out");
    this.key(d, 0.4, { x: mid + dir * 2.4, y: my - 0.3, pose: "hover" }, "out");
    this.key(a, 0.42, { rot: 0 });
    this.key(d, 0.42, { rot: 0 });
    this.wait(0.6);
  }
  airPunch(a: number, d: number) {
    this.ensureAir(a, d);
    this.faceOff(a, d);
    this.approach(a, d, 0.9, "dash");
    const dir = this.dirTo(a, d);
    this.key(a, 0.08, { pose: "wind", rot: 0 }, "out");
    this.wait(0.08); this.anchor();
    this.key(a, 0.07, { pose: "punch" }, "out");
    this.wait(0.07);
    this.impact(this.st[d].x - dir * 0.15, this.head(d) - 0.05, 1.4, true);
    this.splat(d, dir, this.head(d));
    this.hitstop(0.1);
    this.key(d, 0.04, { pose: "knock" });
    this.key(d, 0.6, { x: this.st[d].x + dir * 3.5, y: this.st[d].y - 1.2, rot: -360 }, "out");
    this.trails.push({ who: d, t0: this.T, t1: this.T + 0.6 });
    this.key(d, 0.9, { rot: -360, pose: "hover" }, "inOut");
    this.key(a, 0.6, { pose: "hover" });
    this.wait(0.95);
    this.normRot(d);
  }
  slam(a: number, d: number) {
    if (!this.st[a].air) return this.smash(a, d);
    const dir = this.dirTo(a, d);
    this.anchor();
    // l'attaquant passe au-dessus de l'adversaire
    this.key(a, 0.3, { x: this.st[d].x - dir * 0.2, y: this.st[d].y + 1.6, pose: "raise", rot: 0 }, "inOut");
    this.key(d, 0.3, { pose: "hover" });
    this.addSfx(0.05, "whoosh");
    this.wait(0.3); this.anchor();
    this.key(a, 0.08, { pose: "slam" }, "out");
    this.wait(0.08);
    this.impact(this.st[d].x, this.head(d) + 0.1, 1.6, true);
    this.hitstop(0.12);
    this.key(d, 0.04, { pose: "knock", rot: -90 });
    this.key(d, 0.35, { y: this.st[d].y - 6 }, "in");
    this.trails.push({ who: d, t0: this.T, t1: this.T + 0.35 });
    this.wait(0.35);
    // chute dans un nouveau décor au sol : cratère
    const g = this.nextGroundArena();
    const dx = this.st[d].x;
    this.changeArena(g, false, [dx - dir * 2.5, dx]);
    this.keys[d].push({ t: this.T, x: dx, y: 7, rot: -90, face: -dir, pose: "knock", ease: "linear", glow: false, op: 1 });
    this.keys[a].push({ t: this.T, x: dx - dir * 1.5, y: 9, rot: 0, face: dir, pose: "fly", ease: "linear", glow: false, op: 1 });
    this.st[d] = { ...this.st[d], x: dx, y: 7, rot: -90, face: -dir, pose: "knock" };
    this.st[a] = { ...this.st[a], x: dx - dir * 1.5, y: 9, face: dir, pose: "fly" };
    this.key(d, 0.3, { y: 0, pose: "down" }, "in");
    this.addFx(0.3, "crater", dx, 0, 99, 1.4);
    this.addFx(0.3, "dust", dx, 0, 1.1, 2.4);
    this.addFx(0.3, "shock", dx, 0.2, 0.6, 2.5);
    this.addFx(0.3, "shake", dx, 0, 0.6, 1.4);
    this.addFx(0.3, "flash", 0, 0, 0.15, 0.6);
    this.addSfx(0.3, "boom");
    this.st[d].down = true;
    this.key(a, 0.75, { y: 0, x: dx - dir * 1.6, pose: "land", rot: 0, air: false }, "in");
    this.addFx(0.75, "dust", dx - dir * 1.6, 0, 0.6, 0.9);
    this.addSfx(0.75, "land");
    this.key(a, 1.1, { pose: this.idlePose(a) });
    this.st[d].air = false;
    this.wait(1.15);
  }
  taunt(a: number) {
    this.anchor();
    this.hints.push({ t0: this.T, t1: this.T + 1.1, zoom: 0.5, focus: a });
    this.key(a, 0.25, { pose: this.st[a].air ? "hover" : "proud" }, "out");
    this.key(a, 1.0, {});
    this.wait(1.1);
    this.key(a, 0.25, { pose: this.idlePose(a) });
  }
  victory(a: number) {
    const d = a ? 0 : 1;
    this.anchor();
    if (this.st[a].air) {
      this.key(a, 0.6, { y: 0, pose: "land", air: false }, "in");
      this.wait(0.6);
    }
    this.hints.push({ t0: this.T, t1: this.T + 2.2, zoom: 0.6, focus: a });
    this.key(a, 0.35, { pose: "victory", face: this.dirTo(a, d) }, "back");
    this.addSfx(0.2, "rise", 1.2);
    this.key(a, 2.0, {});
    this.key(d, 2.0, {});
    this.wait(2.1);
  }
  // Saisie : attrape l'adversaire, le soulève par-dessus sa tête et l'écrase derrière lui
  grab(a: number, d: number) {
    if (this.st[a].air || !this.ground()) return this.punch(a, d);
    this.getUp(a); this.getUp(d); this.faceOff(a, d); this.approach(a, d, 0.8, "dash");
    const dir = this.dirTo(a, d);
    const xa = this.st[a].x;
    this.key(a, 0.1, { pose: "grab" }, "out");
    this.key(d, 0.1, { pose: "hitBody" }, "out");
    this.wait(0.1); this.anchor();
    this.addSfx(0, "block");
    this.addFx(0, "shake", 0, 0, 0.12, 0.3);
    // soulevé contre le torse
    this.key(a, 0.16, { pose: "crouch" }, "out");
    this.key(d, 0.16, { x: xa + dir * 0.55, y: 0.45, rot: -25, pose: "knock" }, "out");
    this.wait(0.16); this.anchor();
    // par-dessus la tête
    this.addSfx(0, "whoosh");
    this.ghost(d, 0.5);
    this.key(a, 0.3, { pose: "raise" }, "inOut");
    this.arc(d, 0, 0.3, xa + dir * 0.05, 1.45, 0.2, { rot: -180, pose: "knock" }, 8);
    this.wait(0.3); this.anchor();
    // écrasé derrière
    this.key(a, 0.16, { pose: "slam" }, "in");
    this.arc(d, 0, 0.16, xa - dir * 1.05, 0, 0.1, { rot: -270, pose: "down" }, 6);
    this.wait(0.16);
    const xd = this.st[d].x;
    this.impact(xd, 0.3, 1.3, true);
    this.addFx(0, "crater", xd, 0, 99, 1.1);
    this.addFx(0, "dust", xd, 0, 0.8, 1.2);
    this.addSfx(0, "boom");
    this.hitstop(0.12);
    this.st[d].down = true;
    this.key(a, 0.45, { pose: this.idlePose(a), face: -dir }, "inOut");
    this.wait(0.5);
    this.normRot(d);
  }

  // ================= Techniques spéciales =================
  card(a: number, kind: ActionKind) {
    this.cards.push({ t: this.T, dur: 1.6, text: SPECIAL_NAMES[kind] ?? "", sub: this.F[a].name, who: a });
  }
  // Mise en garde, aura qui s'allume, lignes de concentration, zoom sur l'attaquant
  charge(a: number, d: number, dur = 0.7, pose = "charge") {
    this.getUp(a);
    this.faceOff(a, d);
    this.anchor();
    this.key(a, 0.15, { pose }, "out");
    this.auras.push({ who: a, t0: this.T, t1: this.T + dur + 3 });
    this.addFx(0.05, "focus", 0, 0, dur, 1, { who: a });
    this.hints.push({ t0: this.T, t1: this.T + dur, zoom: 0.62, focus: a });
    this.addSfx(0, "charge", dur);
    this.addFx(0, "shake", 0, 0, dur, 0.12);
    if (!this.st[a].air) this.addFx(0.1, "dust", this.st[a].x, 0, dur, 0.9);
    this.key(a, dur, {}, "linear");
    this.wait(dur);
  }
  auraEnd(a: number) {
    for (let i = this.auras.length - 1; i >= 0; i--) if (this.auras[i].who === a) { this.auras[i].t1 = this.T + 0.3; break; }
  }
  ghost(a: number, dur: number) {
    this.trails.push({ who: a, t0: this.T, t1: this.T + dur, force: true });
  }
  // Ralenti au moment décisif (dernier coup du combat)
  slowMoment(d: number, before = 0.05, after = 0.5) {
    this.warps.push({ s0: this.T - before, s1: this.T + after, speed: 0.22 });
    this.addFx(-before, "rays", this.st[d].x, this.head(d), before + after, 1);
    this.hints.push({ t0: this.T - before - 0.05, t1: this.T + after, zoom: 0.55, focus: d });
    this.addSfx(-before, "rise", 2.4);
  }
  bigHit(a: number, d: number, size = 1.8) {
    const dir = this.dirTo(a, d);
    this.impact(this.st[d].x - dir * 0.15, this.head(d) - 0.1, size, true);
    this.addFx(0, "flash", 0, 0, 0.18, 1);
    this.splat(d, dir, this.head(d));
    this.hitstop(0.14);
  }

  rafale(a: number, d: number, final: boolean) {
    this.card(a, "sp_rafale");
    this.charge(a, d, 0.6);
    this.getUp(d); this.faceOff(a, d); this.approach(a, d, CONTACT, "dash");
    const dir = this.dirTo(a, d);
    this.ghost(a, 1.3);
    this.hints.push({ t0: this.T, t1: this.T + 0.75, zoom: 0.75 });
    for (let k = 0; k < 8; k++) {
      this.key(a, 0.04, { pose: k % 2 ? "punch2" : "punch", x: this.st[a].x + dir * 0.06 }, "out");
      this.wait(0.04);
      const hy = this.head(d) - 0.05 - (k % 3) * 0.25;
      this.addFx(0, "impact", this.st[d].x - dir * 0.2, hy, 0.12, 0.65);
      this.addFx(0, "sparks", this.st[d].x - dir * 0.2, hy, 0.2, 0.6);
      this.addFx(0, "shake", 0, 0, 0.08, 0.25);
      this.addSfx(0, "punch");
      this.key(d, 0.03, { pose: k % 2 ? "hit" : "hitBody", x: this.st[d].x + dir * 0.06 }, "out");
      this.key(a, 0.05, { pose: "wind" }, "inOut");
      this.wait(0.05);
    }
    this.key(a, 0.14, { pose: "wind" }, "out");
    this.wait(0.14); this.anchor();
    if (final) this.slowMoment(d, 0.1, 0.45);
    this.key(a, 0.06, { pose: "punch", x: this.st[a].x + dir * 0.3 }, "out");
    this.wait(0.06);
    this.bigHit(a, d, 1.9);
    this.auraEnd(a);
    this.knockAway(a, d, dir, 5.6);
  }

  tornade(a: number, d: number, final: boolean) {
    this.card(a, "sp_tornade");
    this.charge(a, d, 0.5);
    this.getUp(d); this.faceOff(a, d); this.approach(a, d, 1.25, "dash");
    const dir = this.dirTo(a, d);
    const y0 = this.st[a].y, air = this.st[a].air;
    this.key(a, 0.12, { pose: "crouch" }, "out");
    this.wait(0.12); this.anchor();
    this.addSfx(0, "whoosh");
    if (!air) this.addFx(0, "dust", this.st[a].x, 0, 0.5, 0.9);
    this.ghost(a, 0.9);
    this.addFx(0, "swirl", 0, 0, 0.8, 1, { who: a });
    this.key(a, 0.14, { pose: "spinKick", y: y0 + 0.8, rot: 120 }, "out");
    this.key(a, 0.66, { y: y0 + 0.55, rot: 720 }, "linear");
    for (const [t, big] of [[0.22, false], [0.44, false], [0.66, true]] as [number, boolean][]) {
      this.addFx(t, "impact", this.st[d].x - dir * 0.15, this.chest(d) + 0.2, 0.2, big ? 1.3 : 0.9);
      this.addFx(t, "sparks", this.st[d].x - dir * 0.15, this.chest(d) + 0.2, 0.25, 0.8);
      this.addFx(t, "shake", 0, 0, 0.15, big ? 0.7 : 0.35);
      this.addSfx(t, big ? "heavy" : "punch");
      this.key(d, t, { pose: big ? "hit" : "hitBody", x: this.st[d].x + dir * 0.18 }, "out");
    }
    this.wait(0.66);
    this.normRot(a);
    this.key(a, 0.16, { y: y0, rot: 0, pose: air ? "hover" : "land" }, "in");
    this.wait(0.16);
    if (!air) { this.addFx(0, "dust", this.st[a].x, 0, 0.5, 0.8); this.addSfx(0, "land"); }
    this.key(a, 0.1, { pose: "wind" }, "out");
    this.wait(0.1); this.anchor();
    if (final) this.slowMoment(d, 0.05, 0.45);
    this.key(a, 0.07, { pose: "kick" }, "out");
    this.wait(0.07);
    this.impact(this.st[d].x - dir * 0.1, this.chest(d), 1.6, true);
    this.addFx(0, "flash", 0, 0, 0.15, 0.8);
    this.splat(d, dir, this.chest(d));
    this.hitstop(0.12);
    this.auraEnd(a);
    this.knockAway(a, d, dir, 5);
  }

  dragon(a: number, d: number, final: boolean) {
    if (this.st[a].air || !this.ground()) return this.rafale(a, d, final);
    this.card(a, "sp_dragon");
    this.charge(a, d, 0.6);
    this.getUp(d); this.faceOff(a, d); this.approach(a, d, 0.85, "dash");
    const dir = this.dirTo(a, d);
    this.key(a, 0.14, { pose: "crouch" }, "out");
    this.wait(0.14); this.anchor();
    this.impact(this.st[d].x - dir * 0.1, this.head(d) - 0.1, 1.4, true);
    this.splat(d, dir, this.head(d));
    this.hitstop(0.1);
    const xa = this.st[a].x, xd = this.st[d].x;
    this.ghost(a, 0.9); this.ghost(d, 0.9);
    this.addFx(0, "swirl", 0, 0, 0.75, 1.2, { who: a });
    this.addSfx(0, "rise", 0.8);
    this.addSfx(0.05, "whoosh");
    this.key(a, 0.7, { pose: "uppercut", y: 4.2, x: xa + dir * 0.5, rot: 360 }, "out");
    this.key(d, 0.04, { pose: "knock" }, "out");
    this.key(d, 0.7, { y: 4.9, x: xd + dir * 0.9, rot: -540 }, "out");
    for (const t of [0.2, 0.42]) {
      this.addFx(t, "impact", xd + dir * 0.5, 1.6 + t * 6, 0.18, 0.9);
      this.addSfx(t, "punch");
    }
    this.wait(0.7);
    this.normRot(a); this.normRot(d);
    this.anchor();
    if (final) this.slowMoment(d, 0.05, 0.5);
    this.key(a, 0.06, { pose: "slam" }, "out");
    this.wait(0.06);
    this.impact(this.st[d].x, this.head(d), 2, true);
    this.addFx(0, "boom", this.st[d].x, this.chest(d), 0.6, 0.6, { who: a });
    this.addFx(0, "flash", 0, 0, 0.2, 1);
    this.hitstop(0.14);
    this.auraEnd(a);
    const xdown = this.st[d].x + dir * 0.8;
    this.key(d, 0.45, { y: 0, x: xdown, pose: "down", rot: this.st[d].rot + 90 }, "in");
    this.trails.push({ who: d, t0: this.T, t1: this.T + 0.45 });
    this.addFx(0.45, "crater", xdown, 0, 99, 1.4);
    this.addFx(0.45, "dust", xdown, 0, 1.1, 2.4);
    this.addFx(0.45, "shock", xdown, 0.2, 0.6, 2.5);
    this.addFx(0.45, "shake", xdown, 0, 0.6, 1.4);
    this.addSfx(0.45, "boom");
    this.key(a, 0.45, { pose: "hover", rot: 0 });
    this.key(a, 1.1, { y: 0, x: xdown - dir * 1.6, pose: "land" }, "inOut");
    this.addFx(1.1, "dust", xdown - dir * 1.6, 0, 0.5, 0.8);
    this.addSfx(1.1, "land");
    this.key(a, 1.45, { pose: this.idlePose(a) });
    this.wait(0.45);
    this.st[d].down = true;
    this.wait(1.05);
    this.normRot(d);
  }
    fantome(a: number, d: number, final: boolean) {
    this.card(a, "sp_fantome");
    this.charge(a, d, 0.45);
    this.getUp(d); this.faceOff(a, d);
    const y = this.st[a].y;
    for (let round = 0; round < 2; round++) {
      const dir0 = this.dirTo(a, d);
      // disparition
      this.addFx(0, "puff", this.st[a].x, y + 0.9, 0.45, 1);
      this.addSfx(0, "zap");
      this.key(a, 0.06, { op: 0 }, "linear");
      this.wait(0.06);
      // réapparition derrière (1er tour) puis devant (2e tour)
      const side = round === 0 ? dir0 : -dir0;
      const nx = this.st[d].x + side * 1.0;
      this.anchor();
      this.keys[a].push({ t: this.T + 0.001, x: nx, y, rot: 0, face: -side, pose: "wind", ease: "linear", glow: false, op: 0 });
      this.st[a] = { ...this.st[a], x: nx, face: -side, pose: "wind", op: 0, rot: 0 };
      this.wait(0.1);
      this.addFx(0, "puff", nx, y + 0.9, 0.45, 1);
      this.addSfx(0, "zap");
      this.ghost(a, 0.4);
      this.key(a, 0.06, { op: 1 }, "linear");
      this.wait(0.06); this.anchor();
      const dir = this.dirTo(a, d);
      this.key(a, 0.07, { pose: round === 0 ? "kick" : "punch" }, "out");
      this.wait(0.07);
      this.impact(this.st[d].x - dir * 0.15, round === 0 ? this.chest(d) : this.head(d) - 0.05, 1.2, round === 1);
      this.splat(d, dir, this.chest(d));
      this.hitstop(0.09);
      this.hitReact(d, dir, 0.5, round === 0 ? "hitBody" : "hit", 0.25);
      this.key(a, 0.3, { pose: this.idlePose(a) });
      this.wait(0.32);
    }
    // coup final
    this.faceOff(a, d);
    this.approach(a, d, CONTACT, "dash");
    const dir = this.dirTo(a, d);
    this.key(a, 0.12, { pose: "wind" }, "out");
    this.wait(0.12); this.anchor();
    if (final) this.slowMoment(d, 0.1, 0.45);
    this.key(a, 0.06, { pose: "punch", x: this.st[a].x + dir * 0.3 }, "out");
    this.wait(0.06);
    this.bigHit(a, d, 1.8);
    this.auraEnd(a);
    this.knockAway(a, d, dir, 5);
  }

  onde(a: number, d: number, final: boolean) {
    this.card(a, "sp_onde");
    this.getUp(a); this.getUp(d); this.faceOff(a, d);
    let dir = this.dirTo(a, d);
    if (Math.abs(this.st[d].x - this.st[a].x) < 3) {
      // petit bond en arrière pour prendre de la distance
      this.key(a, 0.1, { pose: "crouch" }, "out");
      this.key(a, 0.38, { pose: "jump", x: this.st[d].x - dir * 3.4, y: this.st[a].y + (this.st[a].air ? 0 : 0.6) }, "out");
      this.addSfx(0.1, "whoosh");
      this.wait(0.38);
      this.key(a, 0.14, { pose: "land", y: this.st[a].air ? this.st[a].y : 0 }, "in");
      this.wait(0.14);
      if (!this.st[a].air) this.addFx(0, "dust", this.st[a].x, 0, 0.4, 0.7);
      dir = this.dirTo(a, d);
    }
    this.addFx(0.15, "orbCharge", 0, 0, 1.0, 1, { who: a });
    this.charge(a, d, 1.0, "ballCharge");
    this.key(a, 0.08, { pose: "release" }, "out");
    this.wait(0.08);
    this.addSfx(0, "laser", 0.35);
    this.addFx(0, "orb", 0, 0, 0.34, 1, { who: a, x2: this.st[d].x - dir * 0.1, y2: this.chest(d) + 0.1 });
    this.addFx(0, "shake", 0, 0, 0.2, 0.4);
    this.key(d, 0.2, { pose: "block" }, "out");
    this.wait(0.34);
    if (final) this.slowMoment(d, 0.02, 0.45);
    this.addFx(0, "boom", this.st[d].x, this.chest(d), 0.8, 1.15, { who: a });
    this.addFx(0, "shock", this.st[d].x, this.chest(d), 0.6, 2);
    this.addFx(0, "flash", 0, 0, 0.25, 1);
    this.addFx(0, "shake", 0, 0, 0.6, 1.3);
    this.addSfx(0, "boom");
    this.hitstop(0.12);
    this.key(a, 0.5, { pose: this.idlePose(a) });
    this.auraEnd(a);
    this.knockAway(a, d, dir, 4.6);
  }

  marteau(a: number, d: number, final: boolean) {
    if (this.st[a].air || !this.ground()) return this.slam(a, d);
    this.card(a, "sp_marteau");
    this.charge(a, d, 0.5);
    this.getUp(d); this.faceOff(a, d);
    const dir = this.dirTo(a, d);
    this.key(a, 0.12, { pose: "crouch" }, "out");
    this.wait(0.12); this.anchor();
    this.addFx(0, "dust", this.st[a].x, 0, 0.7, 1.4);
    this.addSfx(0, "whoosh");
    this.ghost(a, 0.5);
    this.key(a, 0.45, { pose: "raise", y: 3.4, x: this.st[d].x - dir * 0.25 }, "out");
    this.key(d, 0.3, { pose: "block" }, "out");
    this.hints.push({ t0: this.T, t1: this.T + 0.7, zoom: 1.15 });
    this.wait(0.45);
    this.key(a, 0.14, {}, "linear");
    this.wait(0.14); this.anchor();
    if (final) this.slowMoment(d, 0.12, 0.45);
    this.key(a, 0.12, { pose: "slam", y: this.st[d].y + 1.25 }, "in");
    this.ghost(a, 0.15);
    this.wait(0.12);
    this.impact(this.st[d].x, this.head(d) + 0.05, 2, true);
    this.addFx(0, "flash", 0, 0, 0.2, 1);
    this.splat(d, dir, this.head(d));
    this.hitstop(0.14);
    this.auraEnd(a);
    const xd = this.st[d].x;
    this.key(d, 0.15, { pose: "down", rot: -90, y: 0 }, "in");
    this.addFx(0.15, "crater", xd, 0, 99, 1.5);
    this.addFx(0.15, "dust", xd, 0, 1.2, 2.6);
    this.addFx(0.15, "shock", xd, 0.2, 0.6, 2.8);
    this.addFx(0.15, "shake", xd, 0, 0.7, 1.5);
    this.addSfx(0.15, "boom");
    this.key(a, 0.32, { y: 0, x: xd - dir * 0.85, pose: "land" }, "in");
    this.addFx(0.32, "dust", xd - dir * 0.85, 0, 0.5, 0.8);
    this.key(a, 0.9, { pose: this.idlePose(a) });
    this.st[d].down = true;
    this.wait(1.0);
  }
}

export function buildTimeline(p: FightProject, camera = true): Timeline {
  const b = new Builder(p);
  const marks: { s: number; index: number }[] = [];
  p.actions.forEach((act, index) => {
    marks.push({ s: b.T, index });
    const a = act.actor, d = a ? 0 : 1;
    const F = p.fighters[a];
    const next = p.actions[index + 1];
    const final = !next || (next.kind === "victory" && next.actor === a);
    switch (act.kind) {
      case "intro": b.intro(); break;
      case "dash": b.getUp(a); b.faceOff(a, d); b.approach(a, d, CONTACT, "dash"); b.key(a, 0.15, { pose: b.idlePose(a) }); b.wait(0.15); break;
      case "punch": b.st[a].air ? b.airPunch(a, d) : b.punch(a, d); break;
      case "combo": b.combo(a, d); break;
      case "kick": b.kick(a, d); break;
      case "uppercut": b.uppercut(a, d); break;
      case "smash": b.smash(a, d); break;
      case "grab": b.grab(a, d); break;
      case "block": b.block(a, d); break;
      case "dodge": b.dodge(a, d); break;
      case "laser": if (F.powers.laser) b.laser(a, d); else if (F.weapon === "gun") b.shoot(a, d); else b.smash(a, d); break;
      case "shoot": if (F.weapon === "gun") b.shoot(a, d); else if (F.powers.laser) b.laser(a, d); else b.punch(a, d); break;
      case "slash": if (F.weapon === "sword") b.slash(a, d); else b.kick(a, d); break;
      case "flyUp": if (F.powers.fly || p.fighters[d].powers.fly) b.flyUp(F.powers.fly ? a : d, F.powers.fly ? d : a); break;
      case "airClash": b.airClash(a, d); break;
      case "airPunch": b.airPunch(a, d); break;
      case "slam": b.slam(a, d); break;
      case "slowmo": b.smash(a, d, true); break;
      case "getUp": b.getUp(a); break;
      case "taunt": b.taunt(a); break;
      case "victory": b.victory(a); break;
      case "sp_rafale": b.rafale(a, d, final); break;
      case "sp_tornade": b.tornade(a, d, final); break;
      case "sp_dragon": b.dragon(a, d, final); break;
      case "sp_fantome": b.fantome(a, d, final); break;
      case "sp_onde": b.onde(a, d, final); break;
      case "sp_marteau": b.marteau(a, d, final); break;
      case "arena": {
        const g = b.st[0].air ? b.nextGroundArena() : b.nextGroundArena();
        b.changeArena(g, false);
        b.wait(0.5);
        break;
      }
    }
    b.anchor();
  });
  b.wait(0.4);
  b.anchor();
  const storyDur = b.T;
  const warps = b.warps.sort((x, y) => x.s0 - y.s0);
  for (const k of b.keys) k.sort((x, y) => x.t - y.t);
  const tl: Timeline = {
    keys: b.keys,
    auras: b.auras,
    cards: b.cards,
    fx: b.fx,
    sfx: b.sfx,
    warps,
    arenas: b.arenas,
    hints: b.hints,
    trails: b.trails,
    marks: [],
    storyDur,
    videoDur: 0,
    cam: [],
  };
  tl.videoDur = videoAt(tl, storyDur);
  tl.marks = marks.map((m) => ({ ...m, v: videoAt(tl, m.s) }));
  if (camera) tl.cam = computeCamera(p, tl);
  return tl;
}

// ---------------------------------------------------------------- Temps (ralentis)

export function videoAt(tl: Timeline, s: number) {
  let v = 0, cur = 0;
  for (const w of tl.warps) {
    if (w.s0 >= s) break;
    const a = Math.max(w.s0, cur);
    if (a > cur) v += a - cur;
    const b = Math.min(w.s1, s);
    if (b > a) v += (b - a) / w.speed;
    cur = Math.max(cur, w.s1);
    if (cur >= s) return v;
  }
  return v + Math.max(0, s - cur);
}
export function storyAt(tl: Timeline, v: number) {
  let s = 0, vv = 0;
  for (const w of tl.warps) {
    if (w.s0 > s) {
      const span = w.s0 - s;
      if (vv + span >= v) return s + (v - vv);
      vv += span; s = w.s0;
    }
    const st = Math.max(s, w.s0);
    const len = (w.s1 - st) / w.speed;
    if (len > 0) {
      if (vv + len >= v) return st + (v - vv) * w.speed;
      vv += len; s = w.s1;
    }
  }
  return s + (v - vv);
}

// ---------------------------------------------------------------- États

function keyState(keys: Key[], s: number) {
  if (!keys.length) return null;
  if (s <= keys[0].t) return { a: keys[0], b: keys[0], k: 0 };
  let lo = 0, hi = keys.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (keys[m].t <= s) lo = m;
    else hi = m - 1;
  }
  const a = keys[lo], b = keys[Math.min(lo + 1, keys.length - 1)];
  if (b === a || s <= a.t) return { a, b: a, k: 0 };
  const k = EASE[b.ease](Math.min(1, Math.max(0, (s - a.t) / (b.t - a.t || 1))));
  return { a, b, k };
}

// Cycle de course calculé selon la distance parcourue : les pieds ne glissent pas
function runPose(ph: number): Pose {
  const sn = Math.sin(ph), cs = Math.cos(ph);
  const leg = (a: number, c: number): [number, number] => [8 + a * 42, -22 - Math.max(0, c) * 80];
  const arm = (a: number): [number, number] => [22 - a * 52, 88];
  return { lean: 20, head: 4, aF: arm(sn), aB: arm(-sn), lF: leg(sn, cs), lB: leg(-sn, -cs) };
}

function rawAt(tl: Timeline, i: number, s: number) {
  const r = keyState(tl.keys[i], s);
  if (!r) return null;
  const { a, b, k } = r;
  const lerp = (x: number, y: number) => x + (y - x) * k;
  const x = lerp(a.x, b.x);
  const face = k < 0.5 ? a.face : b.face;
  const ph = x * face * 4;
  const pa = a.pose === "run" ? runPose(ph) : POSES[a.pose] ?? POSES.idle;
  const pb = b.pose === "run" ? runPose(ph) : POSES[b.pose] ?? POSES.idle;
  return { a, b, k, x, y: lerp(a.y, b.y), rot: lerp(a.rot, b.rot), face, op: lerp(a.op ?? 1, b.op ?? 1), pose: mixPose(pa, pb, k) };
}

// ---- Membres « à ressort » ----
// Chaque partie du corps suit la pose voulue comme un ressort amorti : elle part un peu en retard,
// dépasse légèrement, puis se stabilise. C'est le « suivi » et le « dépassement » de l'animation à la main.
const SPR_DT = 0.015, SPR_N = 16, SPR_LEAD = 0.03;
function springWeights(zeta: number, omega: number): number[] {
  const wd = omega * Math.sqrt(1 - zeta * zeta);
  const w: number[] = [];
  let sum = 0;
  for (let k = 0; k < SPR_N; k++) {
    const tau = k * SPR_DT + SPR_DT / 2 - SPR_LEAD;
    const v = tau <= 0 ? 0 : Math.exp(-zeta * omega * tau) * Math.sin(wd * tau);
    w.push(v);
    sum += v;
  }
  return w.map((v) => v / sum);
}
const K_ARM = springWeights(0.5, 40); // bras : fouettés, ils dépassent un peu
const K_HEAD = springWeights(0.42, 30); // tête : plus lourde, elle suit avec du retard
const K_BODY = springWeights(0.72, 46); // buste
const K_LEG = springWeights(0.9, 55); // jambes : presque sans rebond, les appuis restent stables

function springPose(ps: Pose[]): Pose {
  const m = (get: (p: Pose) => number, w: number[]) => {
    let acc = 0;
    for (let k = 0; k < ps.length; k++) acc += get(ps[k]) * w[k];
    return acc;
  };
  return {
    lean: m((p) => p.lean, K_BODY), head: m((p) => p.head, K_HEAD),
    aF: [m((p) => p.aF[0], K_ARM), m((p) => p.aF[1], K_ARM)], aB: [m((p) => p.aB[0], K_ARM), m((p) => p.aB[1], K_ARM)],
    lF: [m((p) => p.lF[0], K_LEG), m((p) => p.lF[1], K_LEG)], lB: [m((p) => p.lB[0], K_LEG), m((p) => p.lB[1], K_LEG)],
  };
}

export function fighterAt(tl: Timeline, i: number, s: number): FighterState {
  const cur = rawAt(tl, i, s);
  if (!cur) return { x: 0, y: 0, rot: 0, face: 1, pose: POSES.idle, vx: 0, vy: 0, glowEyes: false, scale: 1, op: 1 };
  const samples: Pose[] = [];
  for (let k = 0; k < SPR_N; k++) samples.push(rawAt(tl, i, s + SPR_LEAD - SPR_DT / 2 - k * SPR_DT)?.pose ?? cur.pose);
  let pose = springPose(samples);
  const { a, b } = cur;
  if ((a.pose.startsWith("idle") && b.pose.startsWith("idle")) || (a.pose === "hover" && b.pose === "hover")) {
    const br = Math.sin(s * 5 + i * 2);
    pose = { ...pose, lean: pose.lean + br * 2, aF: [pose.aF[0] + br * 4, pose.aF[1]], aB: [pose.aB[0] - br * 3, pose.aB[1]] };
    if (a.pose !== "hover") {
      // petits rebonds de boxeur sur place
      const bb = (1 + Math.sin(s * 11 + i * 1.7)) * 0.5;
      pose = { ...pose, lF: [pose.lF[0] + bb * 5, pose.lF[1] - bb * 12], lB: [pose.lB[0] - bb * 3, pose.lB[1] - bb * 9] };
    }
  }
  if (a.pose === "knock" || b.pose === "knock") {
    // projeté : bras et jambes battent dans le vide (effet poupée de chiffon)
    const fa = Math.sin(s * 17 + i * 2.3) * 22, fb = Math.sin(s * 13 + i) * 14;
    pose = { ...pose, aF: [pose.aF[0] + fa, pose.aF[1] + fa * 0.6], aB: [pose.aB[0] - fa * 0.8, pose.aB[1] - fa * 0.4], lF: [pose.lF[0] + fb, pose.lF[1] - Math.abs(fb)], lB: [pose.lB[0] - fb, pose.lB[1] - Math.abs(fb) * 0.7] };
  }
  const prev = rawAt(tl, i, s - 0.02)!;
  const slow = rawAt(tl, i, s - 0.12)!;
  const hover = a.pose === "hover" && b.pose === "hover" ? Math.sin(s * 2.4 + i) * 0.08 : 0;
  return {
    x: cur.x, y: cur.y + hover, rot: cur.rot, face: cur.face, pose,
    vx: (cur.x - prev.x) / 0.02, vy: (cur.y - prev.y) / 0.02,
    glowEyes: a.glow || (b.glow && cur.k > 0.3), scale: 1, op: cur.op,
    cvx: (cur.x - slow.x) / 0.12, cvy: (cur.y - slow.y) / 0.12,
  };
}

export function arenaAt(tl: Timeline, s: number) {
  let i = 0;
  while (i < tl.arenas.length - 1 && tl.arenas[i + 1].t <= s) i++;
  return { arena: tl.arenas[i].arena, seg: i, since: s - tl.arenas[i].t };
}

// ---------------------------------------------------------------- Caméra automatique

export function boxSize(p: FightProject) {
  return p.frame === "wide" ? { W: 1080, H: 608 } : { W: 1080, H: 1080 };
}

function computeCamera(p: FightProject, tl: Timeline) {
  const { W, H } = boxSize(p);
  const A = W / H;
  const out: { cx: number; cy: number; span: number }[] = [];
  let cx = 0, cy = 0, span = 6;
  let lastSeg = -1;
  const dt = 1 / 60;
  for (let s = 0; s <= tl.storyDur + 0.5; s += dt) {
    const f0 = fighterAt(tl, 0, s), f1 = fighterAt(tl, 1, s);
    const { arena, seg } = arenaAt(tl, s);
    const ground = arenaDef(arena).ground;
    let tx = (f0.x + f1.x) / 2;
    let ty = (f0.y + f1.y) / 2 + 0.9;
    let tspan = Math.max(4.4, Math.abs(f0.x - f1.x) + 2.8, (Math.abs(f0.y - f1.y) + 3.0) * A);
    tspan = Math.min(12.5, tspan);
    let focus: number | undefined;
    for (const h of tl.hints) {
      if (s >= h.t0 && s <= h.t1) {
        tspan *= h.zoom;
        if (h.focus !== undefined) {
          focus = h.focus;
          const f = h.focus ? f1 : f0;
          tx = f.x;
          ty = f.y + 1.1;
        }
      }
    }
    tspan = Math.max(2.6 * Math.max(1, A), tspan); // un gros plan garde toujours le personnage entier
    const visH = tspan / A;
    if (ground) ty = Math.max(ty, visH * 0.24);
    if (seg !== lastSeg) {
      cx = tx; cy = ty; span = tspan; lastSeg = seg;
    } else {
      const kp = 1 - Math.exp(-dt * 5), kz = 1 - Math.exp(-dt * 3.2);
      cx += (tx - cx) * kp;
      cy += (ty - cy) * kp;
      span += (tspan - span) * kz;
    }
    // Garde-fou : le (ou les) combattant(s) suivi(s) restent toujours dans l'image
    const keep = focus === undefined ? [f0, f1] : [focus ? f1 : f0];
    if (keep.length === 2) span = Math.max(span, Math.min(16, Math.abs(f0.x - f1.x) / 0.8 + 1));
    const hw = span * 0.4, hh = (span / A) * 0.32;
    for (const f of keep) {
      const fy = f.y + 0.9;
      if (f.x > cx + hw) cx = f.x - hw;
      if (f.x < cx - hw) cx = f.x + hw;
      if (fy > cy + hh) cy = fy - hh;
      if (fy < cy - hh) cy = fy + hh;
    }
    out.push({ cx, cy, span });
  }
  return out;
}

// ---------------------------------------------------------------- Rendu d'une image

const n1 = (v: number) => v.toFixed(1);

export function renderBox(p: FightProject, tl: Timeline, v: number): string {
  const { W, H } = boxSize(p);
  const s = storyAt(tl, Math.min(v, tl.videoDur));
  const ci = Math.min(tl.cam.length - 1, Math.max(0, Math.round(s * 60)));
  const c = tl.cam[ci] ?? { cx: 0, cy: 1, span: 6 };
  // Tremblement de caméra
  let shx = 0, shy = 0;
  for (const f of tl.fx) {
    if (f.type !== "shake" || s < f.t || s > f.t + f.dur) continue;
    const k = 1 - (s - f.t) / f.dur;
    shx += Math.sin(s * 91 + f.seed * 10) * 0.18 * f.size * k;
    shy += Math.cos(s * 77 + f.seed * 7) * 0.12 * f.size * k;
  }
  const cam = { cx: c.cx + shx, cy: c.cy + shy, s: W / c.span };
  const T = (x: number, y: number): [number, number] => [W / 2 + (x - cam.cx) * cam.s, H / 2 - (y - cam.cy) * cam.s];
  const { arena, seg, since } = arenaAt(tl, s);
  const def = arenaDef(arena);
  let out = drawArena(arena, cam, W, H, s);
    // Marques au sol (cratères, éclaboussures)
  for (const f of tl.fx) {
    if (f.arenaSeg !== seg || s < f.t) continue;
    if (f.type === "crater") {
      const k = Math.min(1, (s - f.t) / 0.15);
      const p0 = T(f.x, 0);
      out += `<ellipse cx="${n1(p0[0])}" cy="${n1(p0[1] + 0.06 * cam.s)}" rx="${n1(1.05 * f.size * cam.s * k)}" ry="${n1(0.2 * f.size * cam.s * k)}" fill="${def.crater}" opacity="0.9"/>`;
      out += `<ellipse cx="${n1(p0[0])}" cy="${n1(p0[1] + 0.02 * cam.s)}" rx="${n1(0.75 * f.size * cam.s * k)}" ry="${n1(0.11 * f.size * cam.s * k)}" fill="#000" opacity="0.28"/>`;
    }
    if (f.type === "splat") out += splatSvg(f, s, T, cam.s);
  }

  // Ralenti : fond assombri + rayons
  for (const f of tl.fx) {
    if (f.type !== "rays" || s < f.t || s > f.t + f.dur) continue;
    const k = Math.sin(Math.min(1, (s - f.t) / f.dur) * Math.PI);
    const o = T(f.x, f.y);
    out += `<rect width="${W}" height="${H}" fill="#000" opacity="${(0.45 * k).toFixed(3)}"/>`;
    let rays = "";
    for (let r = 0; r < 14; r++) {
      const a = (r / 14) * Math.PI * 2 + f.seed * 6 + s * 0.6;
      const L = W * 1.2;
      const w = 0.05 + ((r * 37) % 5) * 0.012;
      rays += `<path d="M${n1(o[0])} ${n1(o[1])} L${n1(o[0] + Math.cos(a - w) * L)} ${n1(o[1] + Math.sin(a - w) * L)} L${n1(o[0] + Math.cos(a + w) * L)} ${n1(o[1] + Math.sin(a + w) * L)} Z" fill="#fff" opacity="${(0.35 * k).toFixed(3)}"/>`;
    }
    out += rays;
  }

  // Combattants (avec traînées de vitesse et aura des techniques spéciales)
  const states = [fighterAt(tl, 0, s), fighterAt(tl, 1, s)];
  const colors = [auraColor(p.fighters[0]), auraColor(p.fighters[1])];
  const order = states[0].y < 0.3 && Math.abs(states[0].rot) > 60 ? [0, 1] : states[1].y < 0.3 && Math.abs(states[1].rot) > 60 ? [1, 0] : [1, 0];
  for (const i of order) {
    const op = states[i].op ?? 1;
    for (const tr of tl.trails) {
      if (tr.who !== i || s < tr.t0 || s > tr.t1 + 0.1 || (!p.trails && !tr.force)) continue;
      [0.035, 0.07, 0.105].forEach((back, k) => {
        const g = fighterAt(tl, i, s - back);
        const go = (g.op ?? 1) * [0.32, 0.2, 0.1][k];
        if (go > 0.02) out += drawFighter(p.fighters[i], g, T, cam.s, s - back, go);
      });
    }
    // aura
    for (const au of tl.auras) {
      if (au.who !== i || s < au.t0 || s > au.t1) continue;
      const inten = Math.min(1, (s - au.t0) / 0.15, (au.t1 - s) / 0.25) * op;
      if (inten <= 0.02) continue;
      const fl = 0.85 + Math.sin(s * 37 + i) * 0.15;
      out += `<defs><filter id="aura${i}" x="-60%" y="-60%" width="220%" height="220%"><feMorphology in="SourceAlpha" operator="dilate" radius="${n1(0.07 * cam.s * fl)}" result="d"/><feGaussianBlur in="d" stdDeviation="${n1(0.05 * cam.s)}" result="g"/><feFlood flood-color="${colors[i]}"/><feComposite in2="g" operator="in"/></filter></defs>`;
      out += `<g filter="url(#aura${i})" opacity="${(0.9 * inten).toFixed(3)}">${drawFighter(p.fighters[i], states[i], T, cam.s, s)}</g>`;
      // étincelles qui montent
      const bp = bodyPoint(states[i], 0.3);
      for (let k = 0; k < 7; k++) {
        const ph = (s * 1.6 + k / 7) % 1;
        const xo = Math.sin(k * 12.7 + Math.floor(s * 1.6 + k / 7) * 3.1) * 0.45;
        const q0 = T(bp[0] + xo, bp[1] - 0.8 + ph * 2), q1 = T(bp[0] + xo, bp[1] - 0.8 + ph * 2 + 0.22);
        out += `<line x1="${n1(q0[0])}" y1="${n1(q0[1])}" x2="${n1(q1[0])}" y2="${n1(q1[1])}" stroke="${colors[i]}" stroke-width="${n1(0.04 * cam.s)}" stroke-linecap="round" opacity="${(inten * (1 - ph)).toFixed(3)}"/>`;
      }
    }
    if (op < 0.02) continue;
    if (op > 0.6) out += smearSvg(p.fighters[i], tl, i, s, states[i], T, cam.s);
    // ombre au sol
    if (def.ground && states[i].y < 3) {
      const g = T(states[i].x, 0);
      out += `<ellipse cx="${n1(g[0])}" cy="${n1(g[1])}" rx="${n1(0.5 * cam.s * (1 - states[i].y / 4))}" ry="${n1(0.07 * cam.s)}" fill="#000" opacity="${(0.18 * (1 - states[i].y / 3)).toFixed(3)}"/>`;
    }
    out += drawFighter(p.fighters[i], states[i], T, cam.s, s, op);
  }

  // Effets au premier plan
  for (const f of tl.fx) {
    const age = s - f.t;
    if (age < 0 || age > f.dur || f.type === "crater" || f.type === "splat" || f.type === "rays" || f.type === "shake") continue;
    const k = age / f.dur;
    out += fxSvg(f, k, age, s, T, cam.s, W, H, tl, def.dust, def.glow, colors);
  }

  // Lignes de vitesse quand un combattant va très vite
  for (const st of states) {
    const sp = Math.hypot(st.vx, st.vy);
    if (sp < 9) continue;
    const ang = Math.atan2(-st.vy, st.vx);
    let lines = "";
    const bucket = Math.floor(s * 30);
    for (let l = 0; l < 10; l++) {
      const r1 = Math.sin(bucket * 12.9 + l * 78.2) * 0.5 + 0.5, r2 = Math.sin(bucket * 3.1 + l * 11.7) * 0.5 + 0.5;
      const cxl = r1 * W, cyl = r2 * H, len = (0.25 + r1 * 0.4) * W;
      lines += `<line x1="${n1(cxl)}" y1="${n1(cyl)}" x2="${n1(cxl - Math.cos(ang) * len)}" y2="${n1(cyl - Math.sin(ang) * len)}" stroke="#fff" stroke-width="${n1(2 + r2 * 3)}" opacity="0.35" stroke-linecap="round"/>`;
    }
    out += lines;
    break;
  }

  // Changement de décor : flash blanc
  if (since < 0.25 && seg > 0) out += `<rect width="${W}" height="${H}" fill="#fff" opacity="${(1 - since / 0.25).toFixed(3)}"/>`;

  // Nom de la technique spéciale
  for (const c of tl.cards) {
    const age = s - c.t;
    if (age < 0 || age > c.dur) continue;
    out += cardSvg(c.text, c.sub, colors[c.who], age, c.dur, W, H, c.tag);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" height="100%">${out}</svg>`;
}

// Traînée étirée derrière un poing ou un pied rapide (« smear » de l'animation à la main).
// Calculée par rapport à la hanche : un corps projeté en entier ne laisse pas de traînée, seul un membre qui fouette en laisse.
function smearSvg(f: Fighter, tl: Timeline, i: number, s: number, st: FighterState, T: (x: number, y: number) => [number, number], sc: number): string {
  const cur = extremities(st), mid = extremities(fighterAt(tl, i, s - 0.022)), old = extremities(fighterAt(tl, i, s - 0.045));
  const col = limbColors(f);
  let o = "";
  const parts: ["handF" | "handB" | "footF" | "footB", boolean][] = [["handB", false], ["footB", false], ["footF", true], ["handF", true]];
  for (const [key, front] of parts) {
    const rel = (e: typeof cur): [number, number] => [e[key][0] - e.hip[0], e[key][1] - e.hip[1]];
    const a = rel(cur), b = rel(mid), c = rel(old);
    const dist = Math.hypot(a[0] - c[0], a[1] - c[1]);
    if (dist < 0.3) continue;
    const A = T(cur[key][0], cur[key][1]);
    const B = T(cur.hip[0] + b[0], cur.hip[1] + b[1]);
    const C = T(cur.hip[0] + c[0], cur.hip[1] + c[1]);
    const nrm = (p: [number, number], q: [number, number]): [number, number] => {
      const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1;
      return [-dy / l, dx / l];
    };
    const wA = col.width * 0.55 * sc, wB = wA * 0.55, wC = wA * 0.08;
    const nA = nrm(B, A), nB = nrm(C, A), nC = nrm(C, B);
    const off = (p: [number, number], n: [number, number], w: number, sg: number): [number, number] => [p[0] + n[0] * w * sg, p[1] + n[1] * w * sg];
    const ctrl = (sg: number): [number, number] => {
      const pa = off(A, nA, wA, sg), pb = off(B, nB, wB, sg), pc = off(C, nC, wC, sg);
      return [2 * pb[0] - (pa[0] + pc[0]) / 2, 2 * pb[1] - (pa[1] + pc[1]) / 2];
    };
    const P = (p: [number, number]) => `${n1(p[0])} ${n1(p[1])}`;
    const opac = Math.min(0.6, 0.2 + (dist - 0.3) * 0.9);
    o += `<path d="M${P(off(A, nA, wA, 1))} Q${P(ctrl(1))} ${P(off(C, nC, wC, 1))} L${P(off(C, nC, wC, -1))} Q${P(ctrl(-1))} ${P(off(A, nA, wA, -1))} Z" fill="${front ? col.front : col.back}" opacity="${opac.toFixed(3)}"/>`;
  }
  return o;
}

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function cardSvg(text: string, sub: string, color: string, age: number, dur: number, W: number, H: number, tag = "TECHNIQUE SPÉCIALE") {
  const kin = Math.min(1, age / 0.18);
  const slide = (1 - (1 - Math.pow(1 - kin, 3))) * -W * 0.85;
  const op = age > dur - 0.22 ? Math.max(0, (dur - age) / 0.22) : 1;
  const h = W * 0.1, y0 = Math.max(H * 0.05, W * 0.03), x = slide;
  const right = W * 0.7;
  let o = `<g opacity="${op.toFixed(3)}">`;
  o += `<path d="M${n1(x - 20)} ${n1(y0)} L${n1(x + right)} ${n1(y0)} L${n1(x + right - h * 0.5)} ${n1(y0 + h)} L${n1(x - 20)} ${n1(y0 + h)} Z" fill="#000" opacity="0.78"/>`;
  o += `<path d="M${n1(x - 20)} ${n1(y0 + h)} L${n1(x + right - h * 0.5)} ${n1(y0 + h)} L${n1(x + right - h * 0.56)} ${n1(y0 + h * 1.1)} L${n1(x - 20)} ${n1(y0 + h * 1.1)} Z" fill="${color}"/>`;
  o += `<text x="${n1(x + W * 0.035)}" y="${n1(y0 + h * 0.33)}" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="${n1(h * 0.2)}" fill="${color}" letter-spacing="${n1(h * 0.02)}">${esc(tag)} · ${esc(sub.toUpperCase())}</text>`;
  o += `<text x="${n1(x + W * 0.035)}" y="${n1(y0 + h * 0.82)}" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-style="italic" font-size="${n1(h * 0.46)}" fill="#fff" stroke="#000" stroke-width="${n1(h * 0.03)}" paint-order="stroke">${esc(text)}</text>`;
  return o + "</g>";
}

function splatSvg(f: Fx, s: number, T: (x: number, y: number) => [number, number], sc: number) {
  // giclée qui part dans le sens du coup : quelques gouttes et traînées fines
  const k = Math.min(1, (s - f.t) / 0.12);
  let o = "";
  const dir = f.dir ?? 1;
  for (let i = 0; i < 6; i++) {
    const a = Math.sin(f.seed * 100 + i * 7.3), b = Math.sin(f.seed * 57 + i * 3.1);
    const dist = (0.2 + Math.abs(a) * 0.9) * k;
    const p0 = T(f.x + dir * dist * 0.35, f.y + b * 0.15 * k);
    const p1 = T(f.x + dir * dist, f.y + b * 0.35 * k - dist * 0.1);
    const r = (0.025 + Math.abs(Math.sin(f.seed * 31 + i)) * 0.05) * f.size * sc;
    o += `<line x1="${n1(p0[0])}" y1="${n1(p0[1])}" x2="${n1(p1[0])}" y2="${n1(p1[1])}" stroke="#c8323a" stroke-width="${n1(r * 0.8)}" stroke-linecap="round" opacity="0.75"/>`;
    o += `<circle cx="${n1(p1[0])}" cy="${n1(p1[1])}" r="${n1(r)}" fill="#c8323a" opacity="0.8"/>`;
  }
  return o;
}

function fxSvg(f: Fx, k: number, age: number, s: number, T: (x: number, y: number) => [number, number], sc: number, W: number, H: number, tl: Timeline, dust: string, glow: string, colors: string[]): string {
  const p = T(f.x, f.y);
  const col = colors[f.who ?? 0] ?? "#fff";
  switch (f.type) {
    case "puff": {
      let o = "";
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + f.seed * 5;
        const d = (0.15 + k * 0.7) * sc;
        o += `<circle cx="${n1(p[0] + Math.cos(a) * d)}" cy="${n1(p[1] + Math.sin(a) * d * 1.4)}" r="${n1((0.18 + k * 0.25) * sc)}" fill="#e9e9ee" opacity="${(0.75 * (1 - k)).toFixed(3)}"/>`;
      }
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + f.seed * 9 + k * 2;
        const r1 = 0.3 * sc, r2 = (0.6 + k * 0.6) * sc;
        o += `<line x1="${n1(p[0] + Math.cos(a) * r1)}" y1="${n1(p[1] + Math.sin(a) * r1)}" x2="${n1(p[0] + Math.cos(a) * r2)}" y2="${n1(p[1] + Math.sin(a) * r2)}" stroke="${col}" stroke-width="${n1(0.04 * sc)}" stroke-linecap="round" opacity="${(1 - k).toFixed(3)}"/>`;
      }
      return o;
    }
    case "orbCharge": {
      const st = fighterAt(tl, f.who ?? 0, s);
      const h = T(...handsPoint(st));
      const r = (0.1 + k * 0.26) * sc * (0.9 + Math.sin(s * 40) * 0.1);
      const id = `oc${Math.round(f.seed * 1e6)}`;
      let o = `<defs><radialGradient id="${id}"><stop offset="0" stop-color="#fff"/><stop offset="0.45" stop-color="#fff" stop-opacity="0.95"/><stop offset="0.75" stop-color="${col}" stop-opacity="0.8"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient></defs>`;
      o += `<circle cx="${n1(h[0])}" cy="${n1(h[1])}" r="${n1(r * 1.8)}" fill="url(#${id})"/>`;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.floor(s * 12) * 0.7;
        const ph = (s * 3 + i / 8) % 1;
        const d1 = (1 - ph) * 1.1 * sc + r, d2 = d1 + 0.18 * sc;
        o += `<line x1="${n1(h[0] + Math.cos(a) * d1)}" y1="${n1(h[1] + Math.sin(a) * d1)}" x2="${n1(h[0] + Math.cos(a) * d2)}" y2="${n1(h[1] + Math.sin(a) * d2)}" stroke="${col}" stroke-width="${n1(0.035 * sc)}" stroke-linecap="round" opacity="${(0.4 + ph * 0.6).toFixed(3)}"/>`;
      }
      return o;
    }
    case "orb": {
      const st = fighterAt(tl, f.who ?? 0, f.t);
      const a0 = handsPoint(st);
      const x = a0[0] + ((f.x2 ?? 0) - a0[0]) * k, y = a0[1] + ((f.y2 ?? 0) - a0[1]) * k;
      const id = `ob${Math.round(f.seed * 1e6)}`;
      let o = `<defs><radialGradient id="${id}"><stop offset="0" stop-color="#fff"/><stop offset="0.45" stop-color="#fff" stop-opacity="0.95"/><stop offset="0.75" stop-color="${col}" stop-opacity="0.85"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient></defs>`;
      const dx = (f.x2 ?? 0) - a0[0];
      for (let i = 4; i >= 1; i--) {
        const q = T(x - Math.sign(dx) * i * 0.28, y);
        o += `<circle cx="${n1(q[0])}" cy="${n1(q[1])}" r="${n1((0.5 - i * 0.08) * sc)}" fill="${col}" opacity="${(0.35 - i * 0.07).toFixed(3)}"/>`;
      }
      const q = T(x, y);
      o += `<circle cx="${n1(q[0])}" cy="${n1(q[1])}" r="${n1(0.6 * sc)}" fill="url(#${id})"/>`;
      return o;
    }
    case "swirl": {
      const st = fighterAt(tl, f.who ?? 0, s);
      const c = T(...bodyPoint(st, 0.35));
      let o = "";
      for (let i = 0; i < 3; i++) {
        const a = s * 14 + i * 2.1;
        const r = (0.9 + i * 0.18) * sc * f.size;
        const a1 = a + 1.6;
        o += `<path d="M${n1(c[0] + Math.cos(a) * r)} ${n1(c[1] + Math.sin(a) * r * 0.55)} A${n1(r)} ${n1(r * 0.55)} 0 0 1 ${n1(c[0] + Math.cos(a1) * r)} ${n1(c[1] + Math.sin(a1) * r * 0.55)}" fill="none" stroke="${i === 1 ? col : "#fff"}" stroke-width="${n1(0.07 * sc)}" stroke-linecap="round" opacity="${(0.75 * (1 - k * 0.5)).toFixed(3)}"/>`;
      }
      return o;
    }
    case "focus": {
      // lignes de concentration (style manga) vers l'attaquant
      const st = fighterAt(tl, f.who ?? 0, s);
      const c = T(...bodyPoint(st, 0.5));
      const fade = Math.min(1, age / 0.1, (f.dur - age) / 0.15);
      const bucket = Math.floor(s * 20);
      let o = "";
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2 + Math.sin(bucket * 7.1 + i * 3.3) * 0.06;
        const r1 = W * (0.42 + (Math.sin(bucket * 3.7 + i * 1.9) * 0.5 + 0.5) * 0.18), r2 = W * 1.2;
        const w = 0.006 + ((i * 7) % 5) * 0.002;
        o += `<path d="M${n1(c[0] + Math.cos(a) * r1)} ${n1(c[1] + Math.sin(a) * r1)} L${n1(c[0] + Math.cos(a - w) * r2)} ${n1(c[1] + Math.sin(a - w) * r2)} L${n1(c[0] + Math.cos(a + w) * r2)} ${n1(c[1] + Math.sin(a + w) * r2)} Z" fill="#fff" opacity="${(0.55 * fade).toFixed(3)}"/>`;
      }
      return o;
    }
    case "impact": {
      const r = (0.2 + k * 0.38) * f.size * sc, op = Math.pow(1 - k, 1.5);
      let star = "";
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + f.seed;
        const rr = i % 2 ? r * 0.45 : r * (0.9 + Math.sin(f.seed * 50 + i) * 0.25);
        star += `${i ? "L" : "M"}${n1(p[0] + Math.cos(a) * rr)} ${n1(p[1] + Math.sin(a) * rr)} `;
      }
      return `<path d="${star}Z" fill="#fff" opacity="${op.toFixed(3)}"/><circle cx="${n1(p[0])}" cy="${n1(p[1])}" r="${n1(r * 0.4)}" fill="${glow}" opacity="${op.toFixed(3)}"/>`;
    }
    case "shock": {
      const r = (0.2 + (1 - Math.pow(1 - k, 2)) * 1.3) * f.size * sc;
      return `<ellipse cx="${n1(p[0])}" cy="${n1(p[1])}" rx="${n1(r)}" ry="${n1(r * 0.55)}" fill="none" stroke="#fff" stroke-width="${n1((1 - k) * 0.12 * sc)}" opacity="${(0.85 * (1 - k)).toFixed(3)}"/>`;
    }
    case "sparks": {
      let o = "";
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + f.seed * 9;
        const d1 = (0.2 + k * 0.9) * f.size * sc, d2 = d1 + 0.25 * sc * (1 - k);
        o += `<line x1="${n1(p[0] + Math.cos(a) * d1)}" y1="${n1(p[1] + Math.sin(a) * d1)}" x2="${n1(p[0] + Math.cos(a) * d2)}" y2="${n1(p[1] + Math.sin(a) * d2)}" stroke="#ffe066" stroke-width="${n1(0.05 * sc)}" stroke-linecap="round" opacity="${(1 - k).toFixed(3)}"/>`;
      }
      return o;
    }
    case "dust": {
      let o = "";
      for (let i = 0; i < 9; i++) {
        const side = i % 2 ? 1 : -1;
        const dx = side * (0.2 + i * 0.12) * (0.4 + k) * f.size, dy = 0.1 + k * (0.3 + (i % 3) * 0.15) * f.size;
        const q = T(f.x + dx, f.y + dy);
        const r = (0.12 + k * 0.28 + (i % 3) * 0.04) * f.size * sc;
        o += `<circle cx="${n1(q[0])}" cy="${n1(q[1])}" r="${n1(r)}" fill="${dust}" opacity="${(0.55 * (1 - k)).toFixed(3)}"/>`;
      }
      return o;
    }
    case "boom": {
      const r = (0.25 + Math.min(1, k * 2.5) * 1.3) * f.size * sc, op = k < 0.5 ? 1 : 1 - (k - 0.5) * 2;
      const id = `bm${Math.round(f.seed * 1e6)}`;
      const bc = f.who !== undefined ? col : "#ff3b30", mc = f.who !== undefined ? "#ffffff" : "#ffe3b0";
      return `<defs><radialGradient id="${id}"><stop offset="0" stop-color="#ffffff"/><stop offset="0.35" stop-color="${mc}"/><stop offset="0.7" stop-color="${bc}" stop-opacity="0.8"/><stop offset="1" stop-color="${bc}" stop-opacity="0"/></radialGradient></defs><ellipse cx="${n1(p[0])}" cy="${n1(p[1] - r * 0.3)}" rx="${n1(r * 0.75)}" ry="${n1(r * 1.25)}" fill="url(#${id})" opacity="${op.toFixed(3)}"/>`;
    }
    case "flash":
      return `<rect width="${W}" height="${H}" fill="#fff" opacity="${(f.size * (1 - k)).toFixed(3)}"/>`;
    case "laser": {
      const who = f.who ?? 0, other = who ? 0 : 1;
      const A = fighterAt(tl, who, s), B = fighterAt(tl, other, s);
      const e = eyePoint(A), t = bodyPoint(B, 0.75);
      const grow = Math.min(1, age / 0.08);
      const ex = e[0] + (t[0] - e[0]) * grow, ey = e[1] + (t[1] - e[1]) * grow;
      const a = T(e[0], e[1]), b = T(ex, ey);
      const fl = 0.85 + Math.sin(s * 80) * 0.15;
      let o = `<line x1="${n1(a[0])}" y1="${n1(a[1])}" x2="${n1(b[0])}" y2="${n1(b[1])}" stroke="#ff2020" stroke-width="${n1(0.22 * sc * fl)}" stroke-linecap="round" opacity="0.45"/>`;
      o += `<line x1="${n1(a[0])}" y1="${n1(a[1])}" x2="${n1(b[0])}" y2="${n1(b[1])}" stroke="#ff4040" stroke-width="${n1(0.1 * sc * fl)}" stroke-linecap="round"/>`;
      o += `<line x1="${n1(a[0])}" y1="${n1(a[1])}" x2="${n1(b[0])}" y2="${n1(b[1])}" stroke="#fff" stroke-width="${n1(0.035 * sc)}" stroke-linecap="round"/>`;
      if (grow >= 1) o += `<circle cx="${n1(b[0])}" cy="${n1(b[1])}" r="${n1(0.3 * sc * fl)}" fill="#ffb0a0" opacity="0.8"/>`;
      return o;
    }
    case "muzzle": {
      const h = handPoint(fighterAt(tl, f.who ?? 0, s));
      const st = fighterAt(tl, f.who ?? 0, s);
      const q = T(h[0] + st.face * 0.3, h[1] + 0.02);
      return `<circle cx="${n1(q[0])}" cy="${n1(q[1])}" r="${n1(0.18 * sc * (1 - k * 0.5))}" fill="#ffd34d" opacity="${(1 - k).toFixed(3)}"/><circle cx="${n1(q[0])}" cy="${n1(q[1])}" r="${n1(0.08 * sc)}" fill="#fff" opacity="${(1 - k).toFixed(3)}"/>`;
    }
    case "tracer": {
      const st = fighterAt(tl, f.who ?? 0, s);
      const h = handPoint(st);
      const a = T(h[0] + st.face * 0.3, h[1] + 0.02), b = T(f.x2 ?? 0, f.y2 ?? 0);
      return `<line x1="${n1(a[0])}" y1="${n1(a[1])}" x2="${n1(b[0])}" y2="${n1(b[1])}" stroke="#fff5c0" stroke-width="${n1(0.035 * sc)}" opacity="${(1 - k).toFixed(3)}"/>`;
    }
    case "arc": {
      const dir = f.dir ?? 1, r = 0.9 * sc;
      const a0 = -Math.PI * 0.75, a1 = Math.PI * 0.35;
      const pt = (a: number, rr: number) => `${n1(p[0] + dir * Math.cos(a) * rr)} ${n1(p[1] + Math.sin(a) * rr)}`;
      return `<path d="M${pt(a0, r)} Q${pt((a0 + a1) / 2, r * 1.35)} ${pt(a1, r)} Q${pt((a0 + a1) / 2, r * 0.9)} ${pt(a0, r)} Z" fill="#fff" opacity="${(0.9 * (1 - k)).toFixed(3)}"/>`;
    }
  }
  return "";
}

// ---------------------------------------------------------------- Combat automatique

export function autoFight(p: FightProject, opts: { seconds: number; winner: 0 | 1; seed: number }): Action[] {
  let seed = opts.seed;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const W = opts.winner, L: 0 | 1 = W ? 0 : 1;
  const uid = () => Math.random().toString(36).slice(2, 9);
  const mk = (kind: ActionKind, actor: 0 | 1): Action => ({ id: uid(), kind, actor });
  const acts: Action[] = [mk("intro", 0)];
  const canFly = p.fighters[0].powers.fly || p.fighters[1].powers.fly;
  const moves = (a: 0 | 1): ActionKind[] => {
    const f = p.fighters[a];
    const m: ActionKind[] = ["punch", "combo", "kick", "uppercut", "block", "dodge", "punch", "smash", "grab", "combo"];
    if (f.powers.laser) m.push("laser", "laser");
    if (f.weapon === "gun") m.push("shoot", "shoot");
    if (f.weapon === "sword") m.push("slash", "slash");
    return m;
  };
  const used = new Set<ActionKind>();
  const special = (): ActionKind => {
    const free = SPECIALS.filter((k) => !used.has(k));
    const k = pick(free.length ? free : SPECIALS);
    used.add(k);
    return k;
  };
  // fin du combat : une technique spéciale (au ralenti) puis la victoire
  const tail = [mk(special(), W), mk("victory", W)];
  const total = () => buildTimeline({ ...p, actions: [...acts, ...tail] }, false).videoDur;
  let flown = false, spL = false, spW = false;
  for (let guard = 0; guard < 60; guard++) {
    const progress = buildTimeline({ ...p, actions: acts }, false).videoDur / opts.seconds;
    let chunk: Action[];
    if (canFly && !flown && progress > 0.3 && opts.seconds >= 25) {
      const flyer: 0 | 1 = p.fighters[W].powers.fly ? W : L;
      chunk = [mk("flyUp", flyer), mk("airClash", pick([W, L])), mk("airPunch", L), mk("airPunch", W), mk("slam", W), mk("getUp", L)];
      flown = true;
    } else if (!spL && progress > 0.2 && opts.seconds >= 25) {
      chunk = [mk(special(), L)];
      spL = true;
    } else if (!spW && progress > 0.45 && opts.seconds >= 20) {
      chunk = [mk(special(), W)];
      spW = true;
    } else {
      const a: 0 | 1 = rnd() < 0.6 ? W : L;
      chunk = [mk(pick(moves(a)), a)];
      if (rnd() < 0.1) chunk.push(mk("taunt", a));
    }
    acts.push(...chunk);
    if (total() > opts.seconds + 0.4) {
      acts.splice(acts.length - chunk.length, chunk.length);
      if (chunk.length > 1 || chunk[0].kind.startsWith("sp_")) continue; // trop long : on essaie plus court
      break;
    }
  }
  return [...acts, ...tail];
}

export const DEFAULT_PROJECT = (fighters: [Fighter, Fighter]): FightProject => ({
  title: `${fighters[0].name} Vs ${fighters[1].name}`,
  fighters,
  arenas: ["prairie", "desert"],
  actions: [],
  frame: "square",
  blood: false,
  trails: true,
  sfxVolume: 0.8,
  musicVolume: 0.35,
  musicName: "",
});

export { ARENAS };