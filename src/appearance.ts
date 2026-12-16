// Apparence du site : couleur principale et interface (thème, taille, police, animations).
// Astuce : au lieu de changer des centaines de couleurs une par une, on applique un filtre
// sur toute la page, et le filtre inverse sur les photos et vidéos pour qu'elles gardent leurs vraies couleurs.

export type Theme = "dark" | "light" | "oled" | "neon";

export interface Appearance {
  hue: number; // teinte de la couleur principale (252 = violet d'origine)
  theme: Theme;
  size: 90 | 100 | 110 | 120; // taille de l'interface en %
  font: string; // "" = police d'origine
  calm: boolean; // réduire les animations
}

export const BASE_HUE = 252; // le violet #7c5cf5 du site
export const APPEARANCE_DEFAULT: Appearance = { hue: BASE_HUE, theme: "dark", size: 100, font: "", calm: false };

const key = (userId: string) => `viral-apparence-${userId}`;

export function loadAppearance(userId: string): Appearance {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key(userId)) ?? "{}");
    const r = raw && typeof raw === "object" ? (raw as Partial<Appearance>) : {};
    return {
      hue: typeof r.hue === "number" && r.hue >= 0 && r.hue < 360 ? r.hue : BASE_HUE,
      theme: r.theme === "light" || r.theme === "oled" || r.theme === "neon" ? r.theme : "dark",
      size: r.size === 90 || r.size === 110 || r.size === 120 ? r.size : 100,
      font: typeof r.font === "string" ? r.font.slice(0, 60) : "",
      calm: r.calm === true,
    };
  } catch {
    return APPEARANCE_DEFAULT;
  }
}

export function saveAppearance(userId: string, value: Appearance) {
  try {
    localStorage.setItem(key(userId), JSON.stringify(value));
  } catch {
    /* stockage indisponible : le choix reste pour cette session */
  }
}

// Un filtre et son inverse
type Op = [name: "invert" | "hue-rotate" | "saturate" | "contrast" | "brightness", value: number];
const css = ([name, v]: Op) => (name === "hue-rotate" ? `hue-rotate(${v}deg)` : `${name}(${v})`);
const inverse = ([name, v]: Op): Op => (name === "invert" ? [name, v] : name === "hue-rotate" ? [name, -v] : [name, Number((1 / v).toFixed(4))]);

export function applyAppearance(a: Appearance) {
  const ops: Op[] = [];
  if (a.theme === "light") ops.push(["invert", 1], ["hue-rotate", 180]);
  const delta = ((((a.hue - BASE_HUE) % 360) + 540) % 360) - 180; // le plus petit tour possible
  if (delta !== 0) ops.push(["hue-rotate", delta]);
  if (a.theme === "neon") ops.push(["saturate", 1.5], ["contrast", 1.08]);
  if (a.theme === "oled") ops.push(["brightness", 0.82], ["contrast", 1.12]);

  const rules: string[] = [];
  if (ops.length) {
    const filter = ops.map(css).join(" ");
    const counter = [...ops].reverse().map(inverse).map(css).join(" ");
    rules.push(`html { filter: ${filter}; }`);
    // Photos, vidéos, dessins et pastilles de couleur gardent leurs vraies couleurs
    rules.push(`html img, html video, html canvas, html iframe, html [data-true-colors] { filter: ${counter}; }`);
  }
  if (a.theme === "light") rules.push("html { background-color: #eceef8 !important; }");
  if (a.theme === "oled") rules.push("html { background-color: #000 !important; }");
  if (a.size !== 100) rules.push(`body { zoom: ${a.size / 100}; }`);
  if (a.font) rules.push(`body { font-family: "${a.font.replace(/["\\]/g, "")}", sans-serif !important; } button, input, select, textarea { font-family: inherit; }`);
  if (a.calm)
    rules.push(
      "*, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }",
    );

  let tag = document.getElementById("viral-apparence");
  if (!rules.length) {
    tag?.remove();
    return;
  }
  if (!tag) {
    tag = document.createElement("style");
    tag.id = "viral-apparence";
    document.head.appendChild(tag);
  }
  tag.textContent = rules.join("\n");
}