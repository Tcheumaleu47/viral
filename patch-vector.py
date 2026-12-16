#!/usr/bin/env python3
# Ajoute la section « 06 Animations vectorielles » (studio d'animation) dans l'étape Images de Texte → Vidéo
import os, sys

ROOT = os.path.expanduser("~/viral")
FILE = os.path.join(ROOT, "src/components/steps/ImagesStep.tsx")
NEEDED = ["vectorEngine.ts", "VectorStudio.tsx", "VectorPanel.tsx", "vectorStudio.css"]
MARK = "VectorPanel"

EDITS = [
    (
        'import CutoutsPanel, { LogoCutButton, type Cutout } from "./CutoutsPanel";',
        'import CutoutsPanel, { LogoCutButton, type Cutout } from "./CutoutsPanel";\n'
        'import VectorPanel from "./vector/VectorPanel";\n'
        'import type { VectorAnim } from "./vector/vectorEngine";',
    ),
    (
        "  cutouts: Cutout[]; // images indépendantes (personnages, objets…)\n}",
        "  cutouts: Cutout[]; // images indépendantes (personnages, objets…)\n"
        "  vectors?: VectorAnim[]; // animations vectorielles (studio)\n}",
    ),
    (
        '        <CutoutsPanel format={format} cutouts={imgs.cutouts ?? []} setCutouts={(cutouts) => set("cutouts", cutouts)} />\n      </Panel>',
        '        <CutoutsPanel format={format} cutouts={imgs.cutouts ?? []} setCutouts={(cutouts) => set("cutouts", cutouts)} />\n      </Panel>\n\n'
        "      {/* 06 · Animations vectorielles */}\n"
        '      <Panel num="06" title="Animations vectorielles" hint="Dessine et anime tes propres formes, flèches, textes et icônes, image par image, comme un pro.">\n'
        '        <VectorPanel format={format} anims={imgs.vectors ?? []} setAnims={(vectors) => set("vectors", vectors)} />\n'
        "      </Panel>",
    ),
]

missing = [n for n in NEEDED if not os.path.exists(os.path.join(ROOT, "src/components/steps/vector", n))]
if missing:
    print("ERREUR, rien n'a été modifié : fichiers manquants dans src/components/steps/vector/ → " + ", ".join(missing))
    sys.exit(1)

with open(FILE, encoding="utf-8") as f:
    text = f.read()
if MARK in text:
    print("ImagesStep.tsx : Déjà installé")
    sys.exit(0)

errors = []
for old, new in EDITS:
    if text.count(old) != 1:
        errors.append("texte introuvable → " + old.strip().splitlines()[0][:70])
    else:
        text = text.replace(old, new, 1)
if errors:
    print("ERREUR, rien n'a été modifié :")
    for e in errors:
        print("  -", e)
    sys.exit(1)

with open(FILE, "w", encoding="utf-8") as f:
    f.write(text)
print("ImagesStep.tsx : OK")