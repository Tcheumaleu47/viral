#!/usr/bin/env python3
# Animation vectorielle 2D, partie 2 : bibliothèque de dessins, personnage expressif (expressions, parole,
# cheveux, peau) dans le moteur et le studio. À lancer après patch-anim2d.py.
import os, sys

ROOT = os.path.expanduser("~/viral")
V = os.path.join(ROOT, "src/components/steps/vector")
P = {
    "engine": os.path.join(V, "vectorEngine.ts"),
    "studio": os.path.join(V, "VectorStudio.tsx"),
    "css": os.path.join(V, "vectorStudio.css"),
}
NEEDED = [os.path.join(V, "vectorAssets.ts")]
MARK = {"engine": "assetById", "studio": "vectorAssets", "css": ".vs-lib"}

OLD_PERSON = r'''      if (!toon) {
        shape = `<path d="${legs} ${armL} ${armR} M0 ${neck.toFixed(1)} L0 ${hip.toFixed(1)}" ${strokeAttr}/><circle cx="0" cy="${(-L / 2 + r).toFixed(1)}" r="${r.toFixed(1)}" ${strokeAttr}/>`;
      } else {
        const skin = "#f5c9a0";
        const fo = draw >= 1 ? 1 : Math.max(0, (draw - 0.65) / 0.35);
        shape = `<path d="${legs}" fill="none" stroke="${line}" stroke-width="${(lw * 2.2).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"${dashP}/>`
          + `<rect x="${(-L * 0.13).toFixed(1)}" y="${neck.toFixed(1)}" width="${(L * 0.26).toFixed(1)}" height="${(hip - neck + lw).toFixed(1)}" rx="${(L * 0.08).toFixed(1)}" fill="${fillPaint}" fill-opacity="${fo.toFixed(3)}"/>`
          + `<path d="${armL} ${armR}" fill="none" stroke="${skin}" stroke-opacity="${fo.toFixed(3)}" stroke-width="${(lw * 1.8).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>`
          + `<circle cx="0" cy="${(-L / 2 + r).toFixed(1)}" r="${(r * 1.05).toFixed(1)}" fill="${skin}" fill-opacity="${fo.toFixed(3)}" stroke="${line}" stroke-width="${(lw * 0.6).toFixed(1)}"${dashP}/>`
          + `<circle cx="${(-r * 0.35).toFixed(1)}" cy="${(-L / 2 + r * 0.9).toFixed(1)}" r="${(r * 0.12).toFixed(1)}" fill="#222" fill-opacity="${fo.toFixed(3)}"/><circle cx="${(r * 0.35).toFixed(1)}" cy="${(-L / 2 + r * 0.9).toFixed(1)}" r="${(r * 0.12).toFixed(1)}" fill="#222" fill-opacity="${fo.toFixed(3)}"/>`
          + `<path d="M${(-r * 0.35).toFixed(1)} ${(-L / 2 + r * 1.35).toFixed(1)} Q0 ${(-L / 2 + r * 1.65).toFixed(1)} ${(r * 0.35).toFixed(1)} ${(-L / 2 + r * 1.35).toFixed(1)}" fill="none" stroke="#222" stroke-opacity="${fo.toFixed(3)}" stroke-width="${(lw * 0.5).toFixed(1)}" stroke-linecap="round"/>`;
      }
'''
NEW_PERSON = r'''      // Visage : expression ("mood") et bouche qui parle ("talk")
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
'''

CSS = '''
/* ---------- Bibliothèque de dessins ---------- */
.vs-body { position: relative; }
.vs-lib {
  position: absolute;
  left: 60px;
  top: 8px;
  bottom: 8px;
  width: 300px;
  z-index: 5;
  display: flex;
  flex-direction: column;
  border-radius: 14px;
  border: 1px solid #2a2d40;
  background: #12131e;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55);
  overflow: hidden;
}
.vs-lib-head { display: flex; align-items: center; justify-content: space-between; padding: 10px 12px; border-bottom: 1px solid #22243a; }
.vs-lib-tabs { display: flex; flex-wrap: wrap; gap: 5px; padding: 8px 10px; }
.vs-lib-tabs button,
.vs-lib-head button { padding: 4px 9px; border-radius: 999px; border: 1px solid #2a2d40; background: #1a1c2a; color: #e6e8f5; font-size: 12px; }
.vs-lib-tabs button.on { border-color: #35d6b0; color: #35d6b0; }
.vs-lib-grid { flex: 1; overflow-y: auto; display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; padding: 6px 10px 12px; }
.vs-lib-grid button {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 8px 4px;
  border-radius: 12px;
  border: 1px solid #22243a;
  background: #f6f3ea;
  color: #2b2738;
  font-size: 11px;
}
.vs-lib-grid button:hover { border-color: #35d6b0; transform: translateY(-1px); }
.vs-lib-grid svg { width: 64px; height: 64px; }
.vs-tools .vs-lib-btn.on { background: rgba(53, 214, 176, 0.2); border-color: #35d6b0; }
.vs-skins { display: flex; gap: 5px; }
.vs-skins button { width: 22px; height: 22px; padding: 0; border-radius: 50%; border: 2px solid rgba(255, 255, 255, 0.2); }
.vs-skins button.on { border-color: #35d6b0; }
'''

EDITS = {
    "engine": [
        ("export type Ease =", 'import { assetById } from "./vectorAssets";\n\nexport type Ease ='),
        ('| "check" | "cross" | "person";\nexport type Track', '| "check" | "cross" | "person" | "asset";\nexport type Track'),
        ('| "walk" | "wave";', '| "walk" | "wave" | "talk" | "mood";'),
        ("  wave: number; // personnage : nombre de saluts\n}", "  wave: number; // personnage : nombre de saluts\n  talk: number; // personnage : mouvements de bouche\n  mood: string; // personnage : expression (happy, neutral, sad, surprised, angry)\n}"),
        ('  look?: "stick" | "toon"; // personnage : bâton ou cartoon',
         '  look?: "stick" | "toon"; // personnage : bâton ou cartoon\n  hair?: "none" | "short" | "long" | "spiky" | "bun"; // personnage cartoon\n  hairColor?: string;\n  skin?: string;\n  asset?: string; // dessin de la bibliothèque'),
        ('  { id: "wave", label: "Salut (bras)", step: 0.05, min: 0, person: true },',
         '  { id: "wave", label: "Salut (bras)", step: 0.05, min: 0, person: true },\n  { id: "talk", label: "Parole (bouche)", step: 0.1, min: 0, person: true },\n  { id: "mood", label: "Expression", step: 0, person: true },'),
        ('fill: "#7c5cf5", walk: 0, wave: 0 };', 'fill: "#7c5cf5", walk: 0, wave: 0, talk: 0, mood: "happy" };'),
        ('      if (track === "fill") return mixColor(String(a.v), String(b.v), p);',
         '      if (track === "mood") return t < b.t ? a.v : b.v; // une expression change d\'un coup\n      if (track === "fill") return mixColor(String(a.v), String(b.v), p);'),
        ('    wave: Number(valueAt(o, "wave", t)),\n  };', '    wave: Number(valueAt(o, "wave", t)),\n    talk: Number(valueAt(o, "talk", t)),\n    mood: String(valueAt(o, "mood", t)),\n  };'),
        (OLD_PERSON, NEW_PERSON),
        ('    case "person": {',
         '    case "asset": {\n'
         "      const as = assetById(o.asset);\n"
         "      const op = draw >= 1 ? 1 : Math.max(0, draw);\n"
         '      shape = `<g transform="scale(${(w / 100).toFixed(4)} ${(h / 100).toFixed(4)})" opacity="${op.toFixed(3)}">${as ? as.svg(o.gradient ? fillPaint : s.fill) : ""}</g>`;\n'
         "      break;\n"
         "    }\n"
         '    case "person": {'),
        ('person: "Personnage",\n};', 'person: "Personnage", asset: "Dessin",\n};'),
        ('    look: kind === "person" ? "toon" : undefined,',
         '    look: kind === "person" ? "toon" : undefined,\n    hair: kind === "person" ? "short" : undefined,\n    hairColor: kind === "person" ? "#4a2f1f" : undefined,\n    skin: kind === "person" ? "#f5c9a0" : undefined,'),
        (': fill, walk: 0, wave: 0 },', ': fill, walk: 0, wave: 0, talk: 0, mood: "happy" },'),
        ("export function newAnim(",
         "// Ajoute un dessin de la bibliothèque (taille = hauteur dans la vidéo)\n"
         "export function newAssetObject(id: string, x: number, y: number, size: number): VObj | null {\n"
         "  const as = assetById(id);\n"
         "  if (!as) return null;\n"
         '  return { ...newObject("asset", x, y, Math.round(size * as.ratio), Math.round(size), as.color), name: as.label, asset: id };\n'
         "}\n\n"
         "export function newAnim("),
        ('  { id: "jump", label: "🦘 Saute", personOnly: true },',
         '  { id: "jump", label: "🦘 Saute", personOnly: true },\n'
         '  { id: "talk", label: "🗣️ Parle jusqu\'à la fin", personOnly: true },\n'
         '  { id: "surprise", label: "😮 Devient surpris", personOnly: true },\n'
         '  { id: "sadden", label: "😢 Devient triste", personOnly: true },\n'
         '  { id: "anger", label: "😠 Se fâche", personOnly: true },'),
        ('    case "walkIn":',
         '    case "talk": { const len = Math.max(0.5, duration - t); k("talk", 0, 0, "linear"); k("talk", len, Math.round(len * 3.5), "hold"); break; }\n'
         '    case "surprise": k("mood", 0, String(s.mood), "hold"); k("mood", 0.01, "surprised", "hold"); k("scale", 0.01, s.scale, "out"); k("scale", 0.15, s.scale * 1.08, "out"); k("scale", 0.35, s.scale); break;\n'
         '    case "sadden": k("mood", 0, String(s.mood), "hold"); k("mood", 0.01, "sad", "hold"); k("y", 0.01, s.y, "inOut"); k("y", 0.5, s.y + o.h * 0.03); break;\n'
         '    case "anger": k("mood", 0, String(s.mood), "hold"); k("mood", 0.01, "angry", "hold"); [0.02, 0.07, 0.12, 0.17, 0.22].forEach((dt, i) => k("x", dt, s.x + (i === 4 ? 0 : i % 2 ? -10 : 10), "linear")); break;\n'
         '    case "walkIn":'),
    ],
    "studio": [
        ("  EASES, PRESETS, TEMPLATES, TRACKS, applyPreset, changeValue, makeTemplate, newObject,",
         "  EASES, PRESETS, TEMPLATES, TRACKS, applyPreset, changeValue, makeTemplate, newAssetObject, newObject,"),
        ('} from "./vectorEngine";', '} from "./vectorEngine";\nimport { ASSETS, ASSET_CATS } from "./vectorAssets";'),
        ('const SWATCHES = ["#ffffff", "#000000", "#ff3b5c", "#ff9a3c", "#ffd23f", "#2ecc71", "#35d6b0", "#3fa9ff", "#7c5cf5", "#ff4fd8"];',
         'const SWATCHES = ["#ffffff", "#000000", "#ff3b5c", "#ff9a3c", "#ffd23f", "#2ecc71", "#35d6b0", "#3fa9ff", "#7c5cf5", "#ff4fd8"];\n'
         'const MOODS = [["happy", "😊 Content"], ["neutral", "😐 Neutre"], ["sad", "😢 Triste"], ["surprised", "😮 Surpris"], ["angry", "😠 Fâché"]];\n'
         'const HAIRS = [["short", "Courts"], ["long", "Longs"], ["spiky", "En pics"], ["bun", "Chignon"], ["none", "Chauve"]];\n'
         'const SKINS = ["#ffe0c4", "#f5c9a0", "#e0a878", "#b97a4f", "#8a5634", "#5c3a21"];'),
        ("  const [dirty, setDirty] = useState(false);", "  const [dirty, setDirty] = useState(false);\n  const [lib, setLib] = useState<string | null>(null); // bibliothèque ouverte (catégorie)"),
        ("  // ---------- Actions sur les objets ----------",
         "  function addAsset(id: string) {\n"
         "    const o = newAssetObject(id, W / 2, H / 2, Math.min(W, H) * 0.35);\n"
         "    if (!o) return;\n"
         "    commit({ ...docRef.current, objects: [...docRef.current.objects, o] });\n"
         "    setSelId(o.id);\n"
         '    setTool("select");\n'
         "    setLib(null);\n"
         "  }\n\n"
         "  // ---------- Actions sur les objets ----------"),
        ('          <div className="vs-swatch-pick" title="Couleur des nouvelles formes">',
         '          <button className={`vs-lib-btn${lib ? " on" : ""}`} onClick={() => setLib(lib ? null : "decor")} title="Bibliothèque de dessins">📚</button>\n'
         '          <div className="vs-swatch-pick" title="Couleur des nouvelles formes">'),
        ("        {/* Scène */}",
         "        {lib && (\n"
         '          <div className="vs-lib">\n'
         '            <div className="vs-lib-head">\n'
         "              <strong>📚 Bibliothèque</strong>\n"
         "              <button onClick={() => setLib(null)}>Fermer</button>\n"
         "            </div>\n"
         '            <div className="vs-lib-tabs">\n'
         "              {ASSET_CATS.map((c) => <button key={c.id} className={lib === c.id ? \"on\" : \"\"} onClick={() => setLib(c.id)}>{c.label}</button>)}\n"
         "            </div>\n"
         '            <div className="vs-lib-grid">\n'
         "              {ASSETS.filter((a) => a.cat === lib).map((a) => (\n"
         "                <button key={a.id} onClick={() => addAsset(a.id)} title={`Ajouter : ${a.label}`}>\n"
         '                  <span dangerouslySetInnerHTML={{ __html: `<svg viewBox="-55 -55 110 110">${a.svg(a.color)}</svg>` }} />\n'
         "                  {a.label}\n"
         "                </button>\n"
         "              ))}\n"
         "            </div>\n"
         "          </div>\n"
         "        )}\n\n"
         "        {/* Scène */}"),
        ('{TRACKS.filter((tr) => tr.id !== "fill" && (!tr.person', '{TRACKS.filter((tr) => tr.id !== "fill" && tr.id !== "mood" && (!tr.person'),
        ('                      <option value="stick">Bonhomme bâton</option>\n                    </select>\n                  </div>\n                )}',
         '                      <option value="stick">Bonhomme bâton</option>\n                    </select>\n                  </div>\n                )}\n'
         '                {sel.kind === "person" && (\n'
         '                  <div className="vs-prop">\n'
         "                    <span>Expression</span>\n"
         '                    <select value={String(valueAt(sel, "mood", t))} onChange={(e) => updateObj(sel.id, (o) => changeValue(o, "mood", t, e.target.value))}>\n'
         "                      {MOODS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}\n"
         "                    </select>\n"
         '                    <KeyBtn sel={sel} track="mood" t={t} onClick={() => toggleKey("mood")} />\n'
         "                  </div>\n"
         "                )}\n"
         '                {sel.kind === "person" && sel.look === "toon" && (\n'
         "                  <>\n"
         '                    <div className="vs-prop">\n'
         "                      <span>Cheveux</span>\n"
         '                      <select value={sel.hair ?? "short"} onChange={(e) => updateObj(sel.id, (o) => ({ ...o, hair: e.target.value as VObj["hair"] }))}>\n'
         "                        {HAIRS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}\n"
         "                      </select>\n"
         '                      <input type="color" value={sel.hairColor ?? "#4a2f1f"} onChange={(e) => updateObj(sel.id, (o) => ({ ...o, hairColor: e.target.value }))} aria-label="Couleur des cheveux" />\n'
         "                    </div>\n"
         '                    <div className="vs-prop">\n'
         "                      <span>Peau</span>\n"
         '                      <span className="vs-skins">\n'
         "                        {SKINS.map((c) => <button key={c} className={(sel.skin ?? \"#f5c9a0\") === c ? \"on\" : \"\"} style={{ background: c }} aria-label={`Peau ${c}`} onClick={() => updateObj(sel.id, (o) => ({ ...o, skin: c }))} />)}\n"
         "                      </span>\n"
         "                    </div>\n"
         "                  </>\n"
         "                )}"),
    ],
}

missing = [n for n in NEEDED + list(P.values()) if not os.path.exists(n)]
if missing:
    print("ERREUR, rien n'a été modifié : fichiers manquants →")
    for m in missing:
        print("  -", m.replace(ROOT, "~/viral"))
    sys.exit(1)

errors, out = [], {}
for key, edits in EDITS.items():
    with open(P[key], encoding="utf-8") as f:
        text = f.read()
    if MARK[key] in text:
        print(os.path.basename(P[key]) + " : Déjà installé")
        continue
    if '"person"' not in text:
        errors.append(os.path.basename(P[key]) + " : lance d'abord patch-anim2d.py")
        continue
    for old, new in edits:
        if text.count(old) != 1:
            errors.append(os.path.basename(P[key]) + " : texte introuvable → " + old.strip().splitlines()[0][:70])
        else:
            text = text.replace(old, new, 1)
    out[key] = text

with open(P["css"], encoding="utf-8") as f:
    css = f.read()
if MARK["css"] in css:
    print("vectorStudio.css : Déjà installé")
else:
    out["css"] = css.rstrip() + "\n" + CSS

if errors:
    print("ERREUR, rien n'a été modifié :")
    for e in errors:
        print("  -", e)
    sys.exit(1)
for key, text in out.items():
    with open(P[key], "w", encoding="utf-8") as f:
        f.write(text)
    print(os.path.basename(P[key]) + " : OK")