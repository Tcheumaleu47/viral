// Sous-titres IA : découpage des mots en petits sous-titres, styles « TikTok »,
// et fabrication du fichier .ass que ffmpeg incruste dans la vidéo.
// L'aperçu (dans la page) et la vidéo finale utilisent exactement les mêmes calculs.

export interface Word { text: string; start: number; end: number }
export interface Cue { id: string; start: number; end: number; words: Word[] }

export type StyleId = "karaoke" | "pop" | "classic" | "box" | "neon";
export type FontId = "montserrat" | "anton";
export interface SubsStyle {
  preset: StyleId;
  font: FontId;
  size: number; // hauteur des lettres, en % de la hauteur de la vidéo
  pos: number; // position verticale du centre du texte : 0 = haut, 1 = bas
  color: string; // texte
  highlight: string; // mot en cours
  outline: string; // contour
  upper: boolean; // MAJUSCULES
  maxWords: number; // mots par sous-titre
}

// ass : ffmpeg mesure la taille d'une police autrement que le navigateur → on corrige pour que l'export = l'aperçu
export const FONTS: Record<FontId, { label: string; family: string; width: number; ass: number }> = {
  montserrat: { label: "Montserrat", family: "Montserrat Black", width: 0.66, ass: 1.55 },
  anton: { label: "Anton", family: "Anton", width: 0.5, ass: 1.72 },
};

export const PRESETS: { id: StyleId; label: string; hint: string; style: Partial<SubsStyle> }[] = [
  { id: "karaoke", label: "Karaoké", hint: "Le mot prononcé change de couleur", style: { color: "#ffffff", highlight: "#3ddc84", outline: "#000000", font: "montserrat", upper: true, maxWords: 3 } },
  { id: "pop", label: "Mot à mot", hint: "Les mots apparaissent un par un, en sautant", style: { color: "#ffffff", highlight: "#ffd400", outline: "#000000", font: "montserrat", upper: true, maxWords: 3 } },
  { id: "classic", label: "Classique", hint: "Blanc avec contour noir", style: { color: "#ffffff", highlight: "#ffffff", outline: "#000000", font: "montserrat", upper: false, maxWords: 4 } },
  { id: "box", label: "Bandeau", hint: "Texte sur fond noir", style: { color: "#ffffff", highlight: "#ffd400", outline: "#000000", font: "montserrat", upper: false, maxWords: 4 } },
  { id: "neon", label: "Néon", hint: "Lettres lumineuses", style: { color: "#ffffff", highlight: "#ff3df2", outline: "#ff3df2", font: "anton", upper: true, maxWords: 2 } },
];

export const DEFAULT_STYLE: SubsStyle = {
  preset: "karaoke", font: "montserrat", size: 5.2, pos: 0.7,
  color: "#ffffff", highlight: "#3ddc84", outline: "#000000", upper: true, maxWords: 3,
};

const uid = () => Math.random().toString(36).slice(2, 9);

// Regroupe les mots en sous-titres courts : coupure après une ponctuation, un silence, ou trop de mots
export function buildCues(words: Word[], maxWords: number): Cue[] {
  const cues: Cue[] = [];
  let cur: Word[] = [];
  const maxChars = maxWords <= 1 ? 14 : maxWords === 2 ? 18 : maxWords === 3 ? 24 : 30;
  const flush = () => {
    if (cur.length) cues.push({ id: uid(), start: cur[0].start, end: cur[cur.length - 1].end, words: cur });
    cur = [];
  };
  for (const w of words) {
    if (cur.length) {
      const last = cur[cur.length - 1];
      const chars = cur.reduce((n, x) => n + x.text.length + 1, 0) + w.text.length;
      if (cur.length >= maxWords || w.start - last.end > 0.6 || /[.!?…]$/.test(last.text) || chars > maxChars) flush();
    }
    cur.push(w);
  }
  flush();
  // chaque sous-titre reste un peu à l'écran, sans chevaucher le suivant
  for (let i = 0; i < cues.length; i++) {
    const next = cues[i + 1];
    const minEnd = cues[i].start + 0.35;
    cues[i].end = Math.max(cues[i].end, minEnd);
    if (next) cues[i].end = Math.min(Math.max(cues[i].end, Math.min(next.start, cues[i].end + 0.3)), next.start);
    else cues[i].end += 0.4;
  }
  return cues;
}

// Après modification du texte d'un sous-titre : les mots se répartissent sur sa durée
export function retext(cue: Cue, text: string): Cue {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return { ...cue, words: [] };
  const total = parts.reduce((n, p) => n + p.length + 1, 0);
  const dur = cue.end - cue.start;
  let t = cue.start;
  const words = parts.map((p) => {
    const d = (dur * (p.length + 1)) / total;
    const w = { text: p, start: t, end: t + d };
    t += d;
    return w;
  });
  return { ...cue, words };
}

export const cueText = (c: Cue) => c.words.map((w) => w.text).join(" ");
export const cueAt = (cues: Cue[], t: number) => cues.find((c) => t >= c.start && t < c.end);

// Coupe le sous-titre en 1 ou 2 lignes selon la largeur de l'image
export function splitLines(words: string[], style: SubsStyle, W: number, H: number): number[][] {
  const fs = (style.size / 100) * H;
  const charW = fs * FONTS[style.font].width;
  const maxChars = Math.max(6, Math.floor((W * 0.86) / charW));
  const lines: number[][] = [[]];
  let len = 0;
  words.forEach((w, i) => {
    const add = (len ? 1 : 0) + w.length;
    if (len && len + add > maxChars) {
      lines.push([]);
      len = 0;
    }
    lines[lines.length - 1].push(i);
    len += (len ? 1 : 0) + w.length;
  });
  return lines;
}

// Ce qu'il faut afficher à l'instant t : les mots visibles et celui qui est prononcé
export function frameAt(cue: Cue, t: number, style: SubsStyle) {
  let active = -1;
  cue.words.forEach((w, i) => {
    if (t >= w.start - 0.02) active = i;
  });
  const visible = style.preset === "pop" ? Math.max(0, active) + 1 : cue.words.length;
  const since = active >= 0 ? t - cue.words[active].start : 1;
  return { active, visible, pop: style.preset === "pop" ? Math.max(0, 1 - since / 0.12) : 0 };
}

export const shown = (text: string, style: SubsStyle) => (style.upper ? text.toLocaleUpperCase("fr-FR") : text);

// ---------- Fichier .ass pour ffmpeg ----------
const assColor = (hex: string, alpha = 0) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  const n = m ? m[1] : "ffffff";
  const a = alpha.toString(16).padStart(2, "0").toUpperCase();
  return `&H${a}${n.slice(4, 6)}${n.slice(2, 4)}${n.slice(0, 2)}`.toUpperCase();
};
const assTime = (s: number) => {
  const cs = Math.max(0, Math.round(s * 100));
  const h = Math.floor(cs / 360000), m = Math.floor((cs % 360000) / 6000), sec = Math.floor((cs % 6000) / 100), c = cs % 100;
  return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}.${String(c).padStart(2, "0")}`;
};
const assEsc = (t: string) => t.replace(/\\/g, "＼").replace(/[{}]/g, "");

export function outlinePx(style: SubsStyle, H: number) {
  const fs = (style.size / 100) * H;
  return style.preset === "box" ? fs * 0.08 : style.preset === "neon" ? fs * 0.06 : fs * 0.085;
}

export function toASS(cues: Cue[], style: SubsStyle, W: number, H: number): string {
  const fs = Math.round((style.size / 100) * H * FONTS[style.font].ass);
  const font = FONTS[style.font].family;
  const box = style.preset === "box";
  const out = outlinePx(style, H).toFixed(1);
  const outline = box ? assColor("#000000", 0x50) : assColor(style.outline);
  const shadow = style.preset === "classic" ? (fs * 0.05).toFixed(1) : "0";
  const head = [
    "[Script Info]",
    "ScriptType: v4.00+",
    `PlayResX: ${W}`,
    `PlayResY: ${H}`,
    "WrapStyle: 2",
    "ScaledBorderAndShadow: yes",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Sub,${font},${fs},${assColor(style.color)},${assColor(style.highlight)},${outline},${assColor("#000000", 0x80)},-1,0,0,0,100,100,0,0,${box ? 3 : 1},${out},${shadow},5,0,0,0,1`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ];
  const lines: string[] = [];
  const x = Math.round(W / 2), y = Math.round(style.pos * H);
  const glow = style.preset === "neon" ? `\\blur${Math.max(2, Math.round(fs * 0.08))}` : "";
  for (const cue of cues) {
    if (!cue.words.length) continue;
    const texts = cue.words.map((w) => assEsc(shown(w.text, style)));
    const rows = splitLines(texts, style, W, H);
    const pitch = (style.size / 100) * H * (style.preset === "box" ? 1.54 : 1.12); // écart entre 2 lignes, comme l'aperçu
    // chaque ligne est placée à la main : même position que dans l'aperçu
    const render = (active: number, visible: number, pop: boolean) => {
      const shownRows = rows
        .map((row) =>
          row
            .filter((i) => i < visible)
            .map((i) => {
              if (i !== active || style.preset === "classic" || style.preset === "box") return texts[i];
              const scale = pop ? `\\fscx118\\fscy118\\t(0,120,\\fscx100\\fscy100)` : "";
              return `{\\c${assColor(style.highlight)}${scale}}${texts[i]}{\\c${assColor(style.color)}\\fscx100\\fscy100}`;
            })
            .join(" "),
        )
        .filter((r) => r.length);
      return shownRows.map((r, n) => `{\\an5\\pos(${x},${Math.round(y + (n - (shownRows.length - 1) / 2) * pitch)})${glow}}${r}`);
    };
    const push = (a: number, b: number, rowsText: string[]) =>
      rowsText.forEach((r) => lines.push(`Dialogue: 0,${assTime(a)},${assTime(b)},Sub,,0,0,0,,${r}`));
    if (style.preset === "classic" || style.preset === "box") {
      push(cue.start, cue.end, render(-1, texts.length, false));
      continue;
    }
    // un événement par mot : le mot prononcé est surligné (et apparaît en sautant pour « Mot à mot »)
    cue.words.forEach((w, i) => {
      const a = i === 0 ? cue.start : w.start;
      const b = i === cue.words.length - 1 ? cue.end : cue.words[i + 1].start;
      if (b <= a) return;
      const visible = style.preset === "pop" ? i + 1 : texts.length;
      push(a, b, render(i, visible, style.preset === "pop"));
    });
  }
  return head.concat(lines).join("\n") + "\n";
}

// Dimensions de la vidéo finale
export function outputSize(w: number, h: number, frame: "original" | "vertical") {
  if (frame === "vertical") return { W: 1080, H: 1920 };
  return { W: Math.max(2, Math.floor(w / 2) * 2), H: Math.max(2, Math.floor(h / 2) * 2) };
}