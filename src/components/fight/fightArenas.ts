// Décors de combat dessinés en vectoriel, avec parallaxe (le fond bouge moins vite que le sol).

export type ArenaId = "prairie" | "desert" | "neige" | "ville" | "ciel" | "espace" | "gris";

export interface ArenaDef {
  id: ArenaId;
  label: string;
  icon: string;
  ground: boolean; // false = combat dans les airs (ciel, espace)
  dust: string; // couleur de la poussière
  crater: string; // couleur des cratères
  glow: string; // couleur des étincelles
}

export const ARENAS: ArenaDef[] = [
  { id: "prairie", label: "Prairie", icon: "🌳", ground: true, dust: "#9b7b4f", crater: "#5f4a2f", glow: "#fff3b0" },
  { id: "desert", label: "Désert", icon: "🏜️", ground: true, dust: "#d2b583", crater: "#8a6d45", glow: "#fff0c2" },
  { id: "neige", label: "Montagnes", icon: "🏔️", ground: true, dust: "#ffffff", crater: "#9fb8cf", glow: "#e8f6ff" },
  { id: "ville", label: "Ville", icon: "🌆", ground: true, dust: "#9a9aa8", crater: "#26282f", glow: "#ffd56b" },
  { id: "gris", label: "Arène grise", icon: "⬜", ground: true, dust: "#d0d0d0", crater: "#6d6d6d", glow: "#ffffff" },
  { id: "ciel", label: "Ciel", icon: "☁️", ground: false, dust: "#ffffff", crater: "#ffffff", glow: "#ffffff" },
  { id: "espace", label: "Espace", icon: "🪐", ground: false, dust: "#9fb7ff", crater: "#ffffff", glow: "#cfe0ff" },
];

export const arenaDef = (id: ArenaId) => ARENAS.find((a) => a.id === id) ?? ARENAS[0];

export interface Cam {
  cx: number;
  cy: number;
  s: number; // pixels par mètre
}

// Nombre pseudo-aléatoire stable (le décor ne change pas d'une image à l'autre)
function rnd(a: number, b = 0) {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
}
const n1 = (v: number) => v.toFixed(1);

// Un plan de décor : k = profondeur (0 = très loin, 1 = sol)
function layer(cam: Cam, W: number, H: number, k: number) {
  const sc = cam.s * (0.3 + 0.7 * k);
  const ox = cam.cx * k, oy = cam.cy * k;
  const S = (x: number, y: number): [number, number] => [W / 2 + (x - ox) * sc, H / 2 - (y - oy) * sc];
  const x0 = ox - W / 2 / sc, x1 = ox + W / 2 / sc;
  const y0 = oy - H / 2 / sc, y1 = oy + H / 2 / sc;
  const pt = (x: number, y: number) => {
    const p = S(x, y);
    return `${n1(p[0])} ${n1(p[1])}`;
  };
  return { S, sc, x0, x1, y0, y1, pt };
}

function tiles(x0: number, x1: number, w: number, fn: (i: number, x: number) => string) {
  let out = "";
  for (let i = Math.floor(x0 / w) - 1; i <= Math.ceil(x1 / w) + 1; i++) out += fn(i, i * w);
  return out;
}

// Ligne ondulée (collines, dunes) remplie jusqu'en bas
function ridge(L: ReturnType<typeof layer>, H: number, base: number, amp: number, freq: number, seed: number, col: string, jag = false) {
  const step = (L.x1 - L.x0) / 60;
  let d = "";
  for (let x = L.x0 - step; x <= L.x1 + step; x += step) {
    const y = jag
      ? base + amp * (Math.abs(Math.sin(x * freq + seed)) * 0.7 + Math.abs(Math.sin(x * freq * 2.7 + seed * 2)) * 0.3)
      : base + amp * (Math.sin(x * freq + seed) * 0.6 + Math.sin(x * freq * 2.3 + seed * 1.7) * 0.4);
    d += (d ? " L" : "M") + L.pt(x, y);
  }
  const last = L.S(L.x1 + step, 0), first = L.S(L.x0 - step, 0);
  return `<path d="${d} L${n1(last[0])} ${H + 10} L${n1(first[0])} ${H + 10} Z" fill="${col}"/>`;
}

function cloud(L: ReturnType<typeof layer>, x: number, y: number, w: number, col: string, op = 1) {
  const parts = [[0, 0, 0.5], [0.45, 0.12, 0.38], [-0.45, 0.05, 0.36], [0.2, 0.35, 0.4], [-0.25, 0.3, 0.33]];
  return `<g opacity="${op}">${parts
    .map(([dx, dy, r]) => {
      const p = L.S(x + dx * w, y + dy * w);
      return `<circle cx="${n1(p[0])}" cy="${n1(p[1])}" r="${n1(r * w * L.sc)}" fill="${col}"/>`;
    })
    .join("")}</g>`;
}

function groundRect(L: ReturnType<typeof layer>, W: number, H: number, col: string) {
  const g = L.S(0, 0)[1];
  if (g > H) return "";
  return `<rect x="0" y="${n1(Math.max(-10, g))}" width="${W}" height="${n1(H - Math.max(-10, g) + 10)}" fill="${col}"/>`;
}

export function drawArena(id: ArenaId, cam: Cam, W: number, H: number, time: number): string {
  const sky = (a: string, b: string) => `<defs><linearGradient id="sky-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#sky-${id})"/>`;
  let out = "";
  switch (id) {
    case "prairie": {
      out += sky("#79c3f2", "#e6f5ff");
      const C = layer(cam, W, H, 0.06);
      out += tiles(C.x0 - 20, C.x1 + 20, 16, (i, x) => cloud(C, x + rnd(i) * 8 + time * 0.25, 6 + rnd(i, 1) * 3, 2.5 + rnd(i, 2) * 2, "#ffffff", 0.95));
      const F = layer(cam, W, H, 0.22);
      out += ridge(F, H, 0.6, 1.2, 0.18, 1, "#a8d67f");
      const T = layer(cam, W, H, 0.4);
      out += tiles(T.x0, T.x1, 1.4, (i, x) => {
        const h = 1.3 + rnd(i) * 1.1, r = 0.55 + rnd(i, 3) * 0.45, xx = x + rnd(i, 2) * 0.8;
        const cols = ["#3e7d39", "#4c9443", "#5aa64c"];
        const c = cols[Math.floor(rnd(i, 4) * 3)];
        const a = T.S(xx, h), b = T.S(xx - r * 0.7, h - r * 0.6), d = T.S(xx + r * 0.7, h - r * 0.5);
        return `<circle cx="${n1(b[0])}" cy="${n1(b[1])}" r="${n1(r * 0.8 * T.sc)}" fill="${c}"/><circle cx="${n1(d[0])}" cy="${n1(d[1])}" r="${n1(r * 0.85 * T.sc)}" fill="${c}"/><circle cx="${n1(a[0])}" cy="${n1(a[1])}" r="${n1(r * T.sc)}" fill="${c}"/>`;
      });
      out += groundRect(T, W, H, "#6cb04f");
      const G = layer(cam, W, H, 1);
      out += groundRect(G, W, H, "#86c65b");
      out += tiles(G.x0, G.x1, 2.2, (i, x) => {
        const p = G.S(x + rnd(i) * 2, -0.3 - rnd(i, 1) * 3);
        return `<ellipse cx="${n1(p[0])}" cy="${n1(p[1])}" rx="${n1((0.6 + rnd(i, 2)) * G.sc)}" ry="${n1(0.08 * G.sc)}" fill="#76b54d"/>`;
      });
      break;
    }
    case "desert": {
      out += sky("#8d99a6", "#cbc5b6");
      const C = layer(cam, W, H, 0.05);
      out += tiles(C.x0 - 20, C.x1 + 20, 18, (i, x) => cloud(C, x + rnd(i) * 9 + time * 0.15, 7 + rnd(i, 1) * 3, 3 + rnd(i, 2) * 2, "#9aa3ad", 0.7));
      out += ridge(layer(cam, W, H, 0.14), H, 0.4, 2.6, 0.1, 2, "#5a606d", true);
      out += ridge(layer(cam, W, H, 0.3), H, 0.0, 0.8, 0.22, 5, "#7d828c", true);
      const G = layer(cam, W, H, 1);
      out += groundRect(G, W, H, "#c9a56d");
      out += tiles(G.x0, G.x1, 2.6, (i, x) => {
        const p = G.S(x + rnd(i) * 2, -0.25 - rnd(i, 1) * 3.5);
        const c = rnd(i, 5) > 0.5 ? "#b38f58" : "#d9ba86";
        return `<ellipse cx="${n1(p[0])}" cy="${n1(p[1])}" rx="${n1((0.7 + rnd(i, 2) * 1.2) * G.sc)}" ry="${n1(0.12 * G.sc)}" fill="${c}"/>`;
      });
      break;
    }
    case "neige": {
      out += sky("#5a95d5", "#d3e8f8");
      const M = layer(cam, W, H, 0.14);
      out += tiles(M.x0 - 10, M.x1 + 10, 9, (i, x) => {
        const h = 6 + rnd(i) * 4, w = 5 + rnd(i, 1) * 3, xx = x + rnd(i, 2) * 3;
        return `<path d="M${M.pt(xx - w, -1)} L${M.pt(xx, h)} L${M.pt(xx + w, -1)} Z" fill="#a9c7e8"/><path d="M${M.pt(xx - w, -1)} L${M.pt(xx, h)} L${M.pt(xx + w * 0.15, -1)} Z" fill="#f4f9fd"/><path d="M${M.pt(xx - w * 0.35, h * 0.65)} L${M.pt(xx, h)} L${M.pt(xx + w * 0.35, h * 0.65)} L${M.pt(xx + w * 0.12, h * 0.72)} L${M.pt(xx - w * 0.1, h * 0.6)} Z" fill="#ffffff"/>`;
      });
      const T = layer(cam, W, H, 0.4);
      out += tiles(T.x0, T.x1, 1.3, (i, x) => {
        const h = 1.1 + rnd(i) * 1.0, xx = x + rnd(i, 2) * 0.6;
        return `<path d="M${T.pt(xx - h * 0.3, 0)} L${T.pt(xx, h)} L${T.pt(xx + h * 0.3, 0)} Z" fill="#2f5f52"/>`;
      });
      out += groundRect(T, W, H, "#dfeaf4");
      const G = layer(cam, W, H, 1);
      out += groundRect(G, W, H, "#f1f7fc");
      out += tiles(G.x0, G.x1, 2.4, (i, x) => {
        const p = G.S(x + rnd(i) * 2, -0.3 - rnd(i, 1) * 3);
        return `<ellipse cx="${n1(p[0])}" cy="${n1(p[1])}" rx="${n1((0.6 + rnd(i, 2)) * G.sc)}" ry="${n1(0.08 * G.sc)}" fill="#d7e6f2"/>`;
      });
      break;
    }
    case "ville": {
      out += sky("#ff9a62", "#6a4f9c");
      const B1 = layer(cam, W, H, 0.15);
      out += tiles(B1.x0, B1.x1, 2.4, (i, x) => {
        const h = 4 + rnd(i) * 6, w = 1.8 + rnd(i, 1) * 0.5;
        let win = "";
        for (let yy = 1; yy < h - 0.6; yy += 1.1) for (let xx = 0.35; xx < w - 0.3; xx += 0.6) if (rnd(i * 7 + xx, yy) > 0.55) {
          const p = B1.S(x + xx, yy);
          win += `<rect x="${n1(p[0])}" y="${n1(p[1])}" width="${n1(0.28 * B1.sc)}" height="${n1(0.4 * B1.sc)}" fill="#ffd56b" opacity="0.85"/>`;
        }
        const a = B1.S(x, h), b = B1.S(x + w, 0);
        return `<rect x="${n1(a[0])}" y="${n1(a[1])}" width="${n1(b[0] - a[0])}" height="${n1(b[1] - a[1] + 40)}" fill="#3a3157"/>${win}`;
      });
      const B2 = layer(cam, W, H, 0.35);
      out += tiles(B2.x0, B2.x1, 3.2, (i, x) => {
        const h = 2 + rnd(i) * 2.5, w = 2.6;
        const a = B2.S(x, h), b = B2.S(x + w, 0);
        return `<rect x="${n1(a[0])}" y="${n1(a[1])}" width="${n1(b[0] - a[0])}" height="${n1(b[1] - a[1] + 40)}" fill="#241e3a"/>`;
      });
      const G = layer(cam, W, H, 1);
      out += groundRect(G, W, H, "#3b3e48");
      const g0 = G.S(0, 0)[1];
      out += `<rect x="0" y="${n1(g0)}" width="${W}" height="${n1(0.18 * G.sc)}" fill="#5c606c"/>`;
      out += tiles(G.x0, G.x1, 3, (_i, x) => {
        const a = G.S(x, -1.6), b = G.S(x + 1.6, -1.6);
        return `<line x1="${n1(a[0])}" y1="${n1(a[1])}" x2="${n1(b[0])}" y2="${n1(b[1])}" stroke="#e8e8e8" stroke-width="${n1(0.1 * G.sc)}"/>`;
      });
      break;
    }
    case "gris": {
      out += `<rect width="${W}" height="${H}" fill="#9d9d9d"/>`;
      const G = layer(cam, W, H, 1);
      out += groundRect(G, W, H, "#f3f3f3");
      break;
    }
    case "ciel": {
      out += sky("#3474d0", "#a9d4f6");
      for (const [k, op, size] of [[0.12, 0.6, 3], [0.35, 0.85, 2.4], [0.8, 0.95, 1.8]] as const) {
        const L = layer(cam, W, H, k);
        const tw = 9 / (k + 0.4);
        for (let yi = Math.floor(L.y0 / tw) - 1; yi <= Math.ceil(L.y1 / tw) + 1; yi++) {
          out += tiles(L.x0 - 6, L.x1 + 6, tw, (i, x) => (rnd(i, yi + k) > 0.45 ? cloud(L, x + rnd(i, yi) * tw * 0.6, yi * tw + rnd(yi, i) * tw * 0.6, size + rnd(i, yi * 3) * size, "#ffffff", op) : ""));
        }
      }
      break;
    }
    case "espace": {
      out += `<rect width="${W}" height="${H}" fill="#04050e"/>`;
      const S = layer(cam, W, H, 0.04);
      for (let yi = Math.floor(S.y0 / 6) - 1; yi <= Math.ceil(S.y1 / 6) + 1; yi++) {
        out += tiles(S.x0, S.x1, 6, (i, x) => {
          let st = "";
          for (let k = 0; k < 5; k++) {
            const p = S.S(x + rnd(i, yi * 10 + k) * 6, yi * 6 + rnd(yi * 10 + k, i) * 6);
            st += `<circle cx="${n1(p[0])}" cy="${n1(p[1])}" r="${n1(0.6 + rnd(i + k, yi) * 1.6)}" fill="#ffffff" opacity="${(0.4 + rnd(k, i + yi) * 0.6).toFixed(2)}"/>`;
          }
          return st;
        });
      }
      const E = layer(cam, W, H, 0.12);
      const c = E.S(0, -48), r = 46 * E.sc;
      out += `<defs><radialGradient id="atmo" cx="0.5" cy="0.5" r="0.5"><stop offset="0.9" stop-color="#5ab0ff" stop-opacity="0.8"/><stop offset="1" stop-color="#5ab0ff" stop-opacity="0"/></radialGradient></defs>`;
      out += `<circle cx="${n1(c[0])}" cy="${n1(c[1])}" r="${n1(r * 1.06)}" fill="url(#atmo)"/><circle cx="${n1(c[0])}" cy="${n1(c[1])}" r="${n1(r)}" fill="#2f6fb5"/>`;
      out += `<defs><clipPath id="earth"><circle cx="${n1(c[0])}" cy="${n1(c[1])}" r="${n1(r)}"/></clipPath></defs><g clip-path="url(#earth)">`;
      out += tiles(E.x0 - 10, E.x1 + 10, 7, (i, x) => {
        const p = E.S(x + rnd(i) * 4, -3 - rnd(i, 1) * 3);
        return `<ellipse cx="${n1(p[0])}" cy="${n1(p[1])}" rx="${n1((1.5 + rnd(i, 2) * 2.5) * E.sc)}" ry="${n1((0.6 + rnd(i, 3)) * E.sc)}" fill="#4f9150"/>`;
      });
      out += "</g>";
      break;
    }
  }
  return out;
}