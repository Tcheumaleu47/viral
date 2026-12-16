// Bibliothèque de dessins prêts à l'emploi (dessins originaux, boîte -50…50).
// c = couleur principale choisie par l'utilisateur.

export interface Asset {
  id: string;
  label: string;
  icon: string;
  cat: "decor" | "objets" | "animaux" | "bulles";
  ratio: number; // largeur / hauteur conseillée
  color: string; // couleur principale par défaut
  svg: (c: string) => string;
}

const O = `stroke="#2b2738" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"`;

export const ASSET_CATS: { id: Asset["cat"]; label: string }[] = [
  { id: "decor", label: "🏙️ Décor" },
  { id: "objets", label: "📦 Objets" },
  { id: "animaux", label: "🐾 Animaux" },
  { id: "bulles", label: "💭 Bulles" },
];

export const ASSETS: Asset[] = [
  // ---------- Décor ----------
  {
    id: "house", label: "Maison", icon: "🏠", cat: "decor", ratio: 1, color: "#f4a261",
    svg: (c) => `<rect x="-38" y="-6" width="76" height="52" fill="${c}" ${O}/><path d="M-46 -4 L0 -44 L46 -4 Z" fill="#c0392b" ${O}/><rect x="-10" y="16" width="20" height="30" fill="#7a4a2a" ${O}/><rect x="-32" y="4" width="16" height="14" fill="#bde4ff" ${O}/><rect x="16" y="4" width="16" height="14" fill="#bde4ff" ${O}/><rect x="20" y="-36" width="9" height="16" fill="#8d6e63" ${O}/>`,
  },
  {
    id: "building", label: "Immeuble", icon: "🏢", cat: "decor", ratio: 0.55, color: "#7f8fa6",
    svg: (c) => `<rect x="-30" y="-48" width="60" height="96" fill="${c}" ${O}/>${[-36, -18, 0, 18].map((y) => [-20, -3, 14].map((x) => `<rect x="${x}" y="${y}" width="9" height="11" fill="#ffe58a" ${O}/>`).join("")).join("")}<rect x="-8" y="32" width="16" height="16" fill="#3d3d55" ${O}/>`,
  },
  {
    id: "tree", label: "Arbre", icon: "🌳", cat: "decor", ratio: 0.8, color: "#4caf50",
    svg: (c) => `<rect x="-7" y="8" width="14" height="40" fill="#8d5a3b" ${O}/><circle cx="0" cy="-14" r="30" fill="${c}" ${O}/><circle cx="-22" cy="2" r="16" fill="${c}" ${O}/><circle cx="22" cy="2" r="16" fill="${c}" ${O}/>`,
  },
  {
    id: "pine", label: "Sapin", icon: "🌲", cat: "decor", ratio: 0.65, color: "#2e7d4f",
    svg: (c) => `<rect x="-6" y="30" width="12" height="18" fill="#8d5a3b" ${O}/><path d="M0 -48 L-22 -14 L-12 -14 L-30 12 L-16 12 L-36 34 L36 34 L16 12 L30 12 L12 -14 L22 -14 Z" fill="${c}" ${O}/>`,
  },
  {
    id: "sun", label: "Soleil", icon: "☀️", cat: "decor", ratio: 1, color: "#ffc93c",
    svg: (c) => `${Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5; return `<line x1="${(Math.cos(a) * 30).toFixed(1)}" y1="${(Math.sin(a) * 30).toFixed(1)}" x2="${(Math.cos(a) * 46).toFixed(1)}" y2="${(Math.sin(a) * 46).toFixed(1)}" stroke="${c}" stroke-width="6" stroke-linecap="round"/>`; }).join("")}<circle r="24" fill="${c}" ${O}/>`,
  },
  {
    id: "cloud", label: "Nuage", icon: "☁️", cat: "decor", ratio: 1.7, color: "#ffffff",
    svg: (c) => `<path d="M-38 20 Q-50 20 -48 6 Q-46 -8 -30 -6 Q-28 -28 -6 -26 Q10 -38 24 -20 Q44 -22 44 -2 Q52 18 34 20 Z" fill="${c}" ${O}/>`,
  },
  {
    id: "moon", label: "Lune", icon: "🌙", cat: "decor", ratio: 1, color: "#fff3b0",
    svg: (c) => `<path d="M10 -40 A40 40 0 1 0 38 22 A30 30 0 1 1 10 -40 Z" fill="${c}" ${O}/><circle cx="-12" cy="6" r="4" fill="#e8d98a"/><circle cx="-2" cy="24" r="3" fill="#e8d98a"/>`,
  },
  {
    id: "mountain", label: "Montagne", icon: "⛰️", cat: "decor", ratio: 1.6, color: "#6c7a89",
    svg: (c) => `<path d="M-50 40 L-18 -30 L4 6 L20 -16 L50 40 Z" fill="${c}" ${O}/><path d="M-18 -30 L-27 -10 L-19 -14 L-12 -8 L-9 -12 Z" fill="#fff" ${O}/>`,
  },
  {
    id: "bush", label: "Buisson", icon: "🌿", cat: "decor", ratio: 1.8, color: "#66bb6a",
    svg: (c) => `<path d="M-46 30 Q-50 6 -30 4 Q-26 -18 -4 -12 Q10 -26 26 -10 Q48 -8 46 14 Q50 30 40 30 Z" fill="${c}" ${O}/>`,
  },
  {
    id: "flower", label: "Fleur", icon: "🌼", cat: "decor", ratio: 0.6, color: "#ff6b9a",
    svg: (c) => `<path d="M0 0 L0 48" stroke="#3f9b4a" stroke-width="5"/><path d="M0 30 Q16 18 22 28 Q12 36 0 34" fill="#5cb85c" ${O}/>${Array.from({ length: 6 }, (_, i) => { const a = (i * Math.PI) / 3; return `<circle cx="${(Math.cos(a) * 14).toFixed(1)}" cy="${(-20 + Math.sin(a) * 14).toFixed(1)}" r="10" fill="${c}" ${O}/>`; }).join("")}<circle cx="0" cy="-20" r="8" fill="#ffd23f" ${O}/>`,
  },
  // ---------- Objets ----------
  {
    id: "car", label: "Voiture", icon: "🚗", cat: "objets", ratio: 2, color: "#e74c3c",
    svg: (c) => `<path d="M-48 20 L-48 2 Q-46 -6 -36 -8 L-24 -26 Q-20 -30 -12 -30 L18 -30 Q24 -30 28 -24 L38 -8 Q48 -6 48 4 L48 20 Z" fill="${c}" ${O}/><path d="M-19 -24 L-4 -24 L-4 -9 L-29 -9 Z M2 -24 L18 -24 Q21 -24 23 -20 L30 -9 L2 -9 Z" fill="#bde4ff" ${O}/><circle cx="-28" cy="22" r="11" fill="#2b2738"/><circle cx="-28" cy="22" r="5" fill="#ccc"/><circle cx="28" cy="22" r="11" fill="#2b2738"/><circle cx="28" cy="22" r="5" fill="#ccc"/>`,
  },
  {
    id: "phone", label: "Téléphone", icon: "📱", cat: "objets", ratio: 0.52, color: "#2b2738",
    svg: (c) => `<rect x="-24" y="-46" width="48" height="92" rx="9" fill="${c}" ${O}/><rect x="-19" y="-36" width="38" height="68" rx="3" fill="#7fd3ff"/><circle cx="0" cy="39" r="3.5" fill="#666"/><path d="M-10 -14 h20 M-10 -4 h14 M-10 6 h18" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
  },
  {
    id: "laptop", label: "Ordinateur", icon: "💻", cat: "objets", ratio: 1.5, color: "#9aa5b1",
    svg: (c) => `<rect x="-36" y="-34" width="72" height="48" rx="4" fill="#2b2738" ${O}/><rect x="-31" y="-29" width="62" height="38" fill="#7fd3ff"/><path d="M-46 16 L46 16 L40 28 L-40 28 Z" fill="${c}" ${O}/>`,
  },
  {
    id: "table", label: "Table", icon: "🪑", cat: "objets", ratio: 1.6, color: "#a1683a",
    svg: (c) => `<rect x="-48" y="-14" width="96" height="10" rx="3" fill="${c}" ${O}/><rect x="-42" y="-4" width="8" height="44" fill="${c}" ${O}/><rect x="34" y="-4" width="8" height="44" fill="${c}" ${O}/>`,
  },
  {
    id: "book", label: "Livre", icon: "📘", cat: "objets", ratio: 1.3, color: "#3f7fd8",
    svg: (c) => `<path d="M0 -26 Q-22 -36 -46 -28 L-46 30 Q-22 22 0 32 Q22 22 46 30 L46 -28 Q22 -36 0 -26 Z" fill="${c}" ${O}/><path d="M0 -26 L0 32" ${O}/><path d="M-38 -18 Q-20 -24 -8 -18 M-38 -8 Q-20 -14 -8 -8 M8 -18 Q20 -24 38 -18 M8 -8 Q20 -14 38 -8" fill="none" stroke="#fff" stroke-width="2.5"/>`,
  },
  {
    id: "gift", label: "Cadeau", icon: "🎁", cat: "objets", ratio: 1, color: "#9b59b6",
    svg: (c) => `<rect x="-36" y="-12" width="72" height="56" fill="${c}" ${O}/><rect x="-42" y="-26" width="84" height="16" fill="${c}" ${O}/><rect x="-7" y="-26" width="14" height="70" fill="#ffd23f" ${O}/><path d="M0 -26 Q-30 -50 -20 -30 Q-14 -24 0 -26 Q14 -24 20 -30 Q30 -50 0 -26" fill="#ffd23f" ${O}/>`,
  },
  {
    id: "money", label: "Billets", icon: "💵", cat: "objets", ratio: 1.8, color: "#4caf50",
    svg: (c) => `<rect x="-44" y="-20" width="84" height="44" rx="4" fill="#3c8d40" ${O} transform="rotate(-8)"/><rect x="-40" y="-24" width="84" height="44" rx="4" fill="${c}" ${O}/><circle cx="2" cy="-2" r="13" fill="#e8f5e9" ${O}/><text x="2" y="-1" text-anchor="middle" dominant-baseline="central" font-family="Arial Black, Arial" font-size="16" fill="#2e7d32">€</text>`,
  },
  {
    id: "clock", label: "Horloge", icon: "⏰", cat: "objets", ratio: 1, color: "#ff7043",
    svg: (c) => `<circle r="42" fill="${c}" ${O}/><circle r="34" fill="#fff" ${O}/>${Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6; return `<circle cx="${(Math.cos(a) * 28).toFixed(1)}" cy="${(Math.sin(a) * 28).toFixed(1)}" r="1.8" fill="#2b2738"/>`; }).join("")}<path d="M0 0 L0 -22 M0 0 L14 8" stroke="#2b2738" stroke-width="4" stroke-linecap="round"/>`,
  },
  {
    id: "bulb", label: "Idée (ampoule)", icon: "💡", cat: "objets", ratio: 0.75, color: "#ffd23f",
    svg: (c) => `<path d="M-14 22 Q-14 8 -24 -2 Q-34 -14 -30 -28 Q-24 -46 0 -46 Q24 -46 30 -28 Q34 -14 24 -2 Q14 8 14 22 Z" fill="${c}" ${O}/><rect x="-14" y="22" width="28" height="16" rx="3" fill="#9aa5b1" ${O}/><path d="M-8 44 h16" ${O}/><path d="M-8 4 L0 -14 L8 4" fill="none" stroke="#e67e22" stroke-width="3"/>`,
  },
  {
    id: "coffee", label: "Café", icon: "☕", cat: "objets", ratio: 1.1, color: "#ffffff",
    svg: (c) => `<path d="M-30 -14 L30 -14 L24 38 L-24 38 Z" fill="${c}" ${O}/><path d="M28 -4 Q48 -4 44 12 Q40 24 24 22" fill="none" ${O} stroke-width="5"/><path d="M-12 -24 Q-18 -34 -10 -40 M2 -24 Q-4 -34 4 -42 M16 -24 Q10 -34 18 -40" fill="none" stroke="#9aa5b1" stroke-width="3" stroke-linecap="round"/><rect x="-26" y="-14" width="52" height="8" fill="#6d4c41"/>`,
  },
  // ---------- Animaux ----------
  {
    id: "cat", label: "Chat", icon: "🐱", cat: "animaux", ratio: 1.2, color: "#f39c4a",
    svg: (c) => `<path d="M30 22 Q50 10 44 -12" fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round"/><ellipse cx="6" cy="20" rx="30" ry="20" fill="${c}" ${O}/><circle cx="-24" cy="-12" r="20" fill="${c}" ${O}/><path d="M-40 -22 L-40 -44 L-26 -30 Z M-8 -22 L-8 -44 L-22 -30 Z" fill="${c}" ${O}/><circle cx="-31" cy="-14" r="3" fill="#2b2738"/><circle cx="-17" cy="-14" r="3" fill="#2b2738"/><path d="M-27 -6 L-24 -3 L-21 -6" fill="none" ${O}/><path d="M-44 -6 h-10 M-44 -2 h-9 M-4 -6 h10 M-4 -2 h9" stroke="#2b2738" stroke-width="1.5"/>`,
  },
  {
    id: "dog", label: "Chien", icon: "🐶", cat: "animaux", ratio: 1.25, color: "#c58b55",
    svg: (c) => `<path d="M34 8 Q48 -4 46 -16" fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round"/><ellipse cx="8" cy="16" rx="32" ry="18" fill="${c}" ${O}/><rect x="-18" y="26" width="9" height="20" rx="4" fill="${c}" ${O}/><rect x="24" y="26" width="9" height="20" rx="4" fill="${c}" ${O}/><circle cx="-26" cy="-12" r="20" fill="${c}" ${O}/><ellipse cx="-42" cy="-12" rx="7" ry="15" fill="#7a4a2a" ${O}/><ellipse cx="-38" cy="-4" rx="10" ry="7" fill="#f1d3b3" ${O}/><circle cx="-44" cy="-6" r="3" fill="#2b2738"/><circle cx="-26" cy="-18" r="3" fill="#2b2738"/>`,
  },
  {
    id: "bird", label: "Oiseau", icon: "🐦", cat: "animaux", ratio: 1.2, color: "#3fa9ff",
    svg: (c) => `<ellipse cx="0" cy="4" rx="34" ry="26" fill="${c}" ${O}/><path d="M-6 0 Q10 -24 26 2 Q10 10 -6 0" fill="#2a7fd0" ${O}/><path d="M-34 -2 L-48 4 L-34 8 Z" fill="#ffb300" ${O}/><circle cx="-20" cy="-6" r="4" fill="#2b2738"/><path d="M30 6 L46 -4 L44 14 Z" fill="${c}" ${O}/>`,
  },
  {
    id: "fish", label: "Poisson", icon: "🐟", cat: "animaux", ratio: 1.6, color: "#ff8a3d",
    svg: (c) => `<path d="M28 0 L48 -20 L48 20 Z" fill="${c}" ${O}/><ellipse cx="-4" cy="0" rx="36" ry="24" fill="${c}" ${O}/><circle cx="-24" cy="-6" r="4.5" fill="#2b2738"/><path d="M-2 -18 Q8 0 -2 18" fill="none" stroke="#2b2738" stroke-width="2"/>`,
  },
  // ---------- Bulles et signes ----------
  {
    id: "think", label: "Bulle de pensée", icon: "💭", cat: "bulles", ratio: 1.4, color: "#ffffff",
    svg: (c) => `<path d="M-30 6 Q-48 4 -44 -14 Q-42 -32 -22 -30 Q-12 -46 8 -38 Q30 -46 38 -26 Q50 -12 40 2 Q36 16 16 12 Q0 20 -14 12 Q-26 16 -30 6 Z" fill="${c}" ${O}/><circle cx="-26" cy="26" r="7" fill="${c}" ${O}/><circle cx="-38" cy="40" r="4.5" fill="${c}" ${O}/>`,
  },
  {
    id: "exclaim", label: "Exclamation", icon: "❗", cat: "bulles", ratio: 0.45, color: "#ff3b5c",
    svg: (c) => `<path d="M-10 -46 L10 -46 L6 18 L-6 18 Z" fill="${c}" ${O}/><circle cx="0" cy="36" r="9" fill="${c}" ${O}/>`,
  },
  {
    id: "question", label: "Question", icon: "❓", cat: "bulles", ratio: 0.7, color: "#7c5cf5",
    svg: (c) => `<path d="M-22 -22 Q-22 -46 0 -46 Q24 -46 24 -24 Q24 -8 6 0 L6 14" fill="none" stroke="${c}" stroke-width="14" stroke-linecap="round"/><circle cx="6" cy="36" r="9" fill="${c}"/>`,
  },
  {
    id: "hearts", label: "Cœurs", icon: "💕", cat: "bulles", ratio: 1.2, color: "#ff4f7a",
    svg: (c) => `<path d="M-14 24 C-20 18 -42 6 -42 -8 C-42 -20 -30 -26 -22 -26 C-17 -26 -14 -22 -14 -18 C-14 -22 -11 -26 -6 -26 C2 -26 14 -20 14 -8 C14 6 -8 18 -14 24 Z" fill="${c}" ${O}/><path d="M28 -6 C24 -10 12 -16 12 -24 C12 -30 18 -34 23 -34 C26 -34 28 -32 28 -29 C28 -32 30 -34 33 -34 C38 -34 44 -30 44 -24 C44 -16 32 -10 28 -6 Z" fill="${c}" ${O}/>`,
  },
  {
    id: "zzz", label: "Dodo (Zzz)", icon: "💤", cat: "bulles", ratio: 1, color: "#5b8def",
    svg: (c) => `<text x="-26" y="26" font-family="Arial Black, Arial" font-size="40" fill="${c}" stroke="#2b2738" stroke-width="2">Z</text><text x="2" y="-2" font-family="Arial Black, Arial" font-size="28" fill="${c}" stroke="#2b2738" stroke-width="2">z</text><text x="22" y="-24" font-family="Arial Black, Arial" font-size="20" fill="${c}" stroke="#2b2738" stroke-width="2">z</text>`,
  },
];

export const assetById = (id: string | undefined) => ASSETS.find((a) => a.id === id);