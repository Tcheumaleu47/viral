#!/usr/bin/env python3
# Détourage du logo + « Images indépendantes » (personnage/objet qui entre à l'écran depuis un côté)
import os, sys

ROOT = os.path.expanduser("~/viral")
P = {
    "story": os.path.join(ROOT, "server/story.js"),
    "images": os.path.join(ROOT, "src/components/steps/ImagesStep.tsx"),
    "gen": os.path.join(ROOT, "src/components/steps/GenerateVideo.tsx"),
}
NEEDED = ["server/cutouts-server.js", "server/removeBg.js", "src/components/steps/CutoutsPanel.tsx", "src/components/steps/cutouts.css"]
MARK = {"story": "function prepareCutouts(", "images": "CutoutsPanel", "gen": "cutoutList"}


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


errors = []
for n in NEEDED:
    if not os.path.exists(os.path.join(ROOT, n)):
        errors.append("Fichier manquant : " + n)
if "handleRemoveBg" not in read(os.path.join(ROOT, "server/index.js")):
    errors.append("Lance d'abord patch-hooks.py (il installe la route de détourage /api/remove-bg)")
if errors:
    print("ERREUR, rien n'a été modifié :")
    for e in errors:
        print("  -", e)
    sys.exit(1)

CODE = read(os.path.join(ROOT, "server/cutouts-server.js"))
story = read(P["story"])
build = "function buildAss(settings, rawCaptions, W, H) {\n" if "function buildAss(settings, rawCaptions, W, H) {\n" in story else "function buildAss(settings, captions, W, H) {\n"
layer_anchor = (
    "  // Images des effets d'accroche, par-dessus la vidéo et sous les sous-titres\n"
    if "  // Images des effets d'accroche, par-dessus la vidéo et sous les sous-titres\n" in story
    else '  const pad = settings.format === "band" ? ",pad=1080:1920:0:656:black" : "";'
)
LAYERS = (
    "  // Images indépendantes (personnages, objets…), sous les effets et les sous-titres\n"
    "  for (const layer of await prepareCutouts(settings, work, total, W, H)) {\n"
    '    inputs.push("-loop", "1", "-framerate", String(FPS), "-t", total.toFixed(3), "-i", layer.file);\n'
    "    graph.push(`[${count}:v]${layer.filter}[co${count}]`);\n"
    "    graph.push(`[${current}][co${count}]overlay=x='${layer.x}':y='${layer.y}':eval=frame:enable='${layer.enable}'[withco${count}]`);\n"
    "    current = `withco${count}`;\n"
    "    count++;\n"
    "  }\n\n"
)

gen_text = read(P["gen"])
EDITS = {
    "story": [
        (build, CODE + build),
        (
            "    edits: input.subtitleAnim && Array.isArray(input.edits) ? input.edits.slice(0, 20).map(readEdit) : null,",
            "    edits: input.subtitleAnim && Array.isArray(input.edits) ? input.edits.slice(0, 20).map(readEdit) : null,\n"
            "    cutouts: input.subtitleAnim ? readCutouts(input.cutouts, userId) : [],",
        ),
        (layer_anchor, LAYERS + layer_anchor),
    ],
    "images": [
        ('import type { Format, MediaItem } from "../../types";', 'import type { Format, MediaItem } from "../../types";\nimport CutoutsPanel, { LogoCutButton, type Cutout } from "./CutoutsPanel";'),
        (
            "  edits: Record<string, ImageEdit>; // réglages de chaque image, par identifiant\n}",
            "  edits: Record<string, ImageEdit>; // réglages de chaque image, par identifiant\n  cutouts: Cutout[]; // images indépendantes (personnages, objets…)\n}",
        ),
        ('logoPlace: "top-right", edits: {} };', 'logoPlace: "top-right", edits: {}, cutouts: [] };'),
        (
            '              <button style={chip} onClick={() => set("logo", null)}>Retirer</button>',
            '              <LogoCutButton logo={imgs.logo} onChange={(file) => set("logo", file)} />\n'
            '              <button style={chip} onClick={() => set("logo", null)}>Retirer</button>',
        ),
        (
            "      {/* Aperçu en grand */}",
            "      {/* 05 · Images indépendantes */}\n"
            '      <Panel num="05" title="Images indépendantes" hint="Un personnage ou un objet qui entre à l\'écran depuis le côté que tu choisis, avec ou sans son fond.">\n'
            '        <CutoutsPanel format={format} cutouts={imgs.cutouts ?? []} setCutouts={(cutouts) => set("cutouts", cutouts)} />\n'
            "      </Panel>\n\n"
            "      {/* Aperçu en grand */}",
        ),
    ],
    "gen": [
        *(
            []
            if 'import { getFile } from "./flowStore";' in gen_text
            else [('import type { ScenePlan } from "./ScenesStep";', 'import type { ScenePlan } from "./ScenesStep";\nimport { getFile } from "./flowStore";')]
        ),
        (
            "      // Toutes les places d'images sont remplies",
            "      // Images indépendantes (détourées ou non)\n"
            "      const cutoutList: Record<string, unknown>[] = [];\n"
            "      for (const c of imgs.cutouts ?? []) {\n"
            "        const file = await getFile(`cutout-${c.id}`).catch(() => undefined);\n"
            "        if (!file) continue;\n"
            '        setSending("Envoi des images indépendantes…");\n'
            '        const id = (await readReply(await fetch("/api/story/upload", { method: "POST", body: file }))).id;\n'
            "        cutoutList.push({ image: id, entrance: c.entrance, x: c.x, y: c.y, height: c.height, start: c.start, duration: c.duration, speed: c.speed });\n"
            "      }\n\n"
            "      // Toutes les places d'images sont remplies",
        ),
        ("            images: slots,", "            images: slots,\n            cutouts: cutoutList,"),
    ],
}

out = {}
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