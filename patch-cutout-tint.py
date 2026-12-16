#!/usr/bin/env python3
# Images indépendantes : couleur de l'image (rouge comme ton exemple, or, bleu, noir et blanc)
import os, sys

ROOT = os.path.expanduser("~/viral")
P = {
    "story": os.path.join(ROOT, "server/story.js"),
    "panel": os.path.join(ROOT, "src/components/steps/CutoutsPanel.tsx"),
    "gen": os.path.join(ROOT, "src/components/steps/GenerateVideo.tsx"),
}
MARK = {"story": "CUTOUT_TINTS", "panel": "TINT_CSS", "gen": "tint: c.tint"}


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


if "function prepareCutouts(" not in read(P["story"]):
    print("ERREUR, rien n'a été modifié :\n  - Lance d'abord patch-cutouts.py (les images indépendantes)")
    sys.exit(1)

# Mélange des couleurs : l'image passe en niveaux de gris, puis chaque canal est teinté (la transparence est gardée)
def mixer(r, g, b):
    parts = []
    for out, k in (("r", r), ("g", g), ("b", b)):
        for inp, w in (("r", 0.299), ("g", 0.587), ("b", 0.114)):
            parts.append(f"{out}{inp}={w * k:.3f}")
    return ",colorchannelmixer=" + ":".join(parts) + ":aa=1"

TINTS_JS = (
    "// Couleur des images indépendantes (comme le duo rouge sur fond noir et blanc)\n"
    "const CUTOUT_TINTS = {\n"
    '  none: "",\n'
    f'  red: "{mixer(1.35, 0.5, 0.32)}",\n'
    f'  gold: "{mixer(1.3, 1.0, 0.45)}",\n'
    f'  blue: "{mixer(0.45, 0.75, 1.35)}",\n'
    f'  bw: "{mixer(1, 1, 1)}",\n'
    "};\n\n"
)

EDITS = {
    "story": [
        ("    speed: num(c?.speed, 0.2, 3, 0.8),\n  }));", '    speed: num(c?.speed, 0.2, 3, 0.8),\n    tint: pick(c?.tint, ["none", "red", "gold", "blue", "bw"]),\n  }));'),
        ("// Prépare chaque image et le morceau de filtre", TINTS_JS + "// Prépare chaque image et le morceau de filtre"),
        (
            "force_original_aspect_ratio=decrease,format=rgba`, \"-frames:v\", \"1\", path.join(work, file)]);\n\n    const S = c.start",
            "force_original_aspect_ratio=decrease,format=rgba${CUTOUT_TINTS[c.tint]}`, \"-frames:v\", \"1\", path.join(work, file)]);\n\n    const S = c.start",
        ),
    ],
    "panel": [
        (
            "  speed: number; // durée de l'entrée en secondes\n}",
            '  speed: number; // durée de l\'entrée en secondes\n  tint?: "none" | "red" | "gold" | "blue" | "bw"; // couleur de l\'image\n}',
        ),
        (
            "const fileKey = (id: string) =>",
            'const TINTS: { id: NonNullable<Cutout["tint"]>; label: string }[] = [\n'
            '  { id: "none", label: "Naturelle" },\n'
            '  { id: "red", label: "🔴 Rouge" },\n'
            '  { id: "gold", label: "🟡 Or" },\n'
            '  { id: "blue", label: "🔵 Bleu" },\n'
            '  { id: "bw", label: "⚫ Noir et blanc" },\n'
            "];\n"
            "// Même rendu dans l'aperçu (approximatif) que dans la vidéo\n"
            "const TINT_CSS: Record<string, string> = {\n"
            '  none: "none",\n'
            '  red: "grayscale(1) sepia(1) saturate(6) hue-rotate(-35deg)",\n'
            '  gold: "grayscale(1) sepia(1) saturate(2.5) brightness(1.05)",\n'
            '  blue: "grayscale(1) sepia(1) saturate(4) hue-rotate(180deg)",\n'
            '  bw: "grayscale(1)",\n'
            "};\n\n"
            "const fileKey = (id: string) =>",
        ),
        (
            "            <label className=\"co-label\">\n              Taille ·",
            '            <p className="co-label">Couleur de l\'image</p>\n'
            '            <div className="co-chips">\n'
            "              {TINTS.map((o) => (\n"
            '                <button key={o.id} type="button" className={(current.tint ?? "none") === o.id ? "on" : ""} onClick={() => update({ tint: o.id })}>\n'
            "                  {o.label}\n"
            "                </button>\n"
            "              ))}\n"
            "            </div>\n\n"
            "            <label className=\"co-label\">\n              Taille ·",
        ),
        (
            'style={{ height: `${current.height}%`, ["--co-speed" as string]: `${current.speed}s` }}',
            'style={{ height: `${current.height}%`, filter: TINT_CSS[current.tint ?? "none"], ["--co-speed" as string]: `${current.speed}s` }}',
        ),
    ],
    "gen": [
        ("speed: c.speed });", 'speed: c.speed, tint: c.tint ?? "none" });'),
    ],
}

errors, out = [], {}
for key, edits in EDITS.items():
    text = read(P[key])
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