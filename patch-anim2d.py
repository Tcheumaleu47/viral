#!/usr/bin/env python3
# Active la carte « 06 Animation vectorielle 2D » : nouveau type de projet (narration → scènes animées → vidéo)
# + un personnage animable (marche, salut) dans le studio vectoriel
import os, sys

ROOT = os.path.expanduser("~/viral")
C = os.path.join(ROOT, "src/components")
P = {
    "engine": os.path.join(C, "steps/vector/vectorEngine.ts"),
    "studio": os.path.join(C, "steps/vector/VectorStudio.tsx"),
    "type": os.path.join(C, "steps/TypeStep.tsx"),
    "flow": os.path.join(C, "CreateFlow.tsx"),
}
NEEDED = [os.path.join(C, "anim2d", n) for n in ("Anim2DStudio.tsx", "anim2d.css")]
MARK = {"engine": '"person"', "studio": '"person"', "type": "onVector", "flow": "Anim2DStudio"}

PERSON_RENDER = r'''    case "person": {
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
      if (!toon) {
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
      break;
    }
    default: {'''

EDITS = {
    "engine": [
        ('| "check" | "cross";\nexport type Track', '| "check" | "cross" | "person";\nexport type Track'),
        ('| "blur" | "fill";', '| "blur" | "fill" | "walk" | "wave";'),
        ("  blur: number;\n  fill: string;\n}", "  blur: number;\n  fill: string;\n  walk: number; // personnage : nombre de pas\n  wave: number; // personnage : nombre de saluts\n}"),
        ("  hidden?: boolean;\n  locked?: boolean;\n  base: Base;", '  look?: "stick" | "toon"; // personnage : bâton ou cartoon\n  hidden?: boolean;\n  locked?: boolean;\n  base: Base;'),
        ("export const TRACKS: { id: Track; label: string; step: number; min?: number; max?: number }[] = [",
         "export const TRACKS: { id: Track; label: string; step: number; min?: number; max?: number; person?: boolean }[] = ["),
        ('  { id: "fill", label: "Couleur", step: 0 },\n];',
         '  { id: "fill", label: "Couleur", step: 0 },\n  { id: "walk", label: "Pas (marche)", step: 0.05, person: true },\n  { id: "wave", label: "Salut (bras)", step: 0.05, min: 0, person: true },\n];\n\n'
         "const DEFAULTS: Base = { x: 0, y: 0, scale: 1, scaleX: 1, scaleY: 1, rotate: 0, opacity: 1, draw: 1, blur: 0, fill: \"#7c5cf5\", walk: 0, wave: 0 };"),
        ("  if (!keys || keys.length === 0) return o.base[track];", "  if (!keys || keys.length === 0) return o.base[track] ?? DEFAULTS[track];"),
        ('    fill: String(valueAt(o, "fill", t)),\n  };', '    fill: String(valueAt(o, "fill", t)),\n    walk: Number(valueAt(o, "walk", t)),\n    wave: Number(valueAt(o, "wave", t)),\n  };'),
        ("    default: {\n      const d = o.kind === \"path\"", PERSON_RENDER + "\n      const d = o.kind === \"path\""),
        ('bubble: "Bulle", check: "Coche", cross: "Croix",\n};', 'bubble: "Bulle", check: "Coche", cross: "Croix", person: "Personnage",\n};'),
        ("    base: { x, y, scale: 1, scaleX: 1, scaleY: 1, rotate: 0, opacity: 1, draw: 1, blur: 0, fill: kind === \"text\" ? \"#ffffff\" : fill },",
         "    look: kind === \"person\" ? \"toon\" : undefined,\n    base: { x, y, scale: 1, scaleX: 1, scaleY: 1, rotate: 0, opacity: 1, draw: 1, blur: 0, fill: kind === \"text\" ? \"#ffffff\" : fill, walk: 0, wave: 0 },"),
        ("export const PRESETS: { id: string; label: string; textOnly?: boolean }[] = [",
         "export const PRESETS: { id: string; label: string; textOnly?: boolean; personOnly?: boolean }[] = [\n  { id: \"walkIn\", label: \"🚶 Arrive en marchant\", personOnly: true },\n  { id: \"walkOut\", label: \"🚶 Part en marchant\", personOnly: true },\n  { id: \"walkHere\", label: \"👣 Marche sur place\", personOnly: true },\n  { id: \"hello\", label: \"👋 Salue\", personOnly: true },\n  { id: \"jump\", label: \"🦘 Saute\", personOnly: true },"),
        ("  switch (id) {\n    case \"pop\":",
         "  switch (id) {\n"
         "    case \"walkIn\": k(\"x\", 0, -o.w * s.scale, \"linear\"); k(\"x\", 2, s.x); k(\"walk\", 0, s.walk, \"linear\"); k(\"walk\", 2, s.walk + 4, \"hold\"); break;\n"
         "    case \"walkOut\": k(\"x\", 0, s.x, \"linear\"); k(\"x\", 2, W + o.w * s.scale); k(\"walk\", 0, s.walk, \"linear\"); k(\"walk\", 2, s.walk + 4, \"hold\"); break;\n"
         "    case \"walkHere\": k(\"walk\", 0, s.walk, \"linear\"); k(\"walk\", 2, s.walk + 4, \"hold\"); break;\n"
         "    case \"hello\": k(\"wave\", 0, 0, \"linear\"); k(\"wave\", 1.6, 3, \"hold\"); k(\"wave\", 1.7, 0, \"hold\"); break;\n"
         "    case \"jump\": k(\"y\", 0, s.y, \"out\"); k(\"y\", 0.3, s.y - o.h * 0.35, \"in\"); k(\"y\", 0.6, s.y, \"out\"); k(\"scaleY\", 0, 1, \"out\"); k(\"scaleY\", 0.08, 0.85, \"out\"); k(\"scaleY\", 0.2, 1.05, \"inOut\"); k(\"scaleY\", 0.6, 1, \"out\"); k(\"scaleY\", 0.66, 0.88, \"out\"); k(\"scaleY\", 0.8, 1); break;\n"
         "    case \"pop\":"),
    ],
    "studio": [
        ('  { id: "check", icon: "✔", label: "Coche", key: "" },',
         '  { id: "person", icon: "🧍", label: "Personnage", key: "h" },\n  { id: "check", icon: "✔", label: "Coche", key: "" },'),
        ('        h = drag.kind === "line" || drag.kind === "arrow" ? S * 0.12 : S * 0.3;',
         '        h = drag.kind === "line" || drag.kind === "arrow" ? S * 0.12 : drag.kind === "person" ? S * 0.5 : S * 0.3;\n        if (drag.kind === "person") w = h * 0.5;'),
        ('{TRACKS.filter((tr) => tr.id !== "fill").map((tr) => (', '{TRACKS.filter((tr) => tr.id !== "fill" && (!tr.person || sel.kind === "person")).map((tr) => ('),
        ("{PRESETS.filter((p) => !p.textOnly || sel.kind === \"text\").map((p) => (",
         "{PRESETS.filter((p) => (!p.textOnly || sel.kind === \"text\") && (!p.personOnly || sel.kind === \"person\")).map((p) => ("),
        ('                {sel.kind === "rect" && <Slider label="Coins arrondis"',
         '                {sel.kind === "person" && (\n'
         '                  <div className="vs-prop">\n'
         "                    <span>Style</span>\n"
         '                    <select value={sel.look ?? "stick"} onChange={(e) => updateObj(sel.id, (o) => ({ ...o, look: e.target.value as "stick" | "toon" }))}>\n'
         '                      <option value="toon">Cartoon (corps coloré)</option>\n'
         '                      <option value="stick">Bonhomme bâton</option>\n'
         "                    </select>\n"
         "                  </div>\n"
         "                )}\n"
         '                {sel.kind === "rect" && <Slider label="Coins arrondis"'),
    ],
    "type": [
        ("  onStory: () => void;\n}", "  onStory: () => void;\n  onVector: () => void;\n}"),
        ('    to: "🧑‍🎨",\n    available: false,\n  },', '    to: "🧑‍🎨",\n    available: true,\n    vector: true,\n  },'),
        ("function TypeStep({ onChoose, onStory }: TypeStepProps) {", "function TypeStep({ onChoose, onStory, onVector }: TypeStepProps) {"),
        ('onClick={"story" in type ? onStory : onChoose}>', 'onClick={"story" in type ? onStory : "vector" in type ? onVector : onChoose}>'),
    ],
    "flow": [
        ('import StoryStudio from "./story/StoryStudio";', 'import StoryStudio from "./story/StoryStudio";\nimport Anim2DStudio from "./anim2d/Anim2DStudio";'),
        ("  const [storyOpen, setStoryOpen] = useState(false);", "  const [storyOpen, setStoryOpen] = useState(false);\n  const [vectorOpen, setVectorOpen] = useState(false); // projet « Animation vectorielle 2D »"),
        ("    setStoryOpen(false);\n    setReview(false);", "    setStoryOpen(false);\n    setVectorOpen(false);\n    setReview(false);"),
        ('    <div className="wizard" hidden={storyOpen}>',
         "    {vectorOpen && <Anim2DStudio storageKey={`viral-anim2d-${userId}`} onBack={() => setVectorOpen(false)} />}\n"
         '    <div className="wizard" hidden={storyOpen || vectorOpen}>'),
        ("onStory={openStory} />}", "onStory={openStory} onVector={() => { setVectorOpen(true); window.scrollTo({ top: 0 }); }} />}"),
    ],
}

missing = [n for n in NEEDED + [P["engine"], P["studio"]] if not os.path.exists(n)]
if missing:
    print("ERREUR, rien n'a été modifié : fichiers manquants →")
    for m in missing:
        print("  -", m.replace(ROOT, "~/viral"))
    print("(installe d'abord patch-vector.py et crée les fichiers du dossier anim2d)")
    sys.exit(1)

errors, out = [], {}
for key, edits in EDITS.items():
    with open(P[key], encoding="utf-8") as f:
        text = f.read()
    if MARK[key] in text:
        print(os.path.basename(P[key]) + " : Déjà installé")
        continue
    for old, new in edits:
        if text.count(old) != 1:
            errors.append(os.path.basename(P[key]) + " : texte introuvable → " + old.strip().splitlines()[0][:70])
        else:
            text = text.replace(old, new, 1)
    out[key] = text

if errors:
    print("ERREUR, rien n'a été modifié :")
    for e in errors:
        print("  -", e)
    sys.exit(1)
for key, text in out.items():
    with open(P[key], "w", encoding="utf-8") as f:
        f.write(text)
    print(os.path.basename(P[key]) + " : OK")