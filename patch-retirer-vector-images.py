#!/usr/bin/env python3
# Retire la section « 06 Animations vectorielles » de l'étape Images (Texte → Vidéo).
# Le studio vectoriel reste installé : il sert au projet « 06 Animation vectorielle 2D ».
import os, sys

FILE = os.path.expanduser("~/viral/src/components/steps/ImagesStep.tsx")

EDITS = [
    (
        'import CutoutsPanel, { LogoCutButton, type Cutout } from "./CutoutsPanel";\n'
        'import VectorPanel from "./vector/VectorPanel";\n'
        'import type { VectorAnim } from "./vector/vectorEngine";',
        'import CutoutsPanel, { LogoCutButton, type Cutout } from "./CutoutsPanel";',
    ),
    (
        "  cutouts: Cutout[]; // images indépendantes (personnages, objets…)\n"
        "  vectors?: VectorAnim[]; // animations vectorielles (studio)\n}",
        "  cutouts: Cutout[]; // images indépendantes (personnages, objets…)\n}",
    ),
    (
        "      </Panel>\n\n"
        "      {/* 06 · Animations vectorielles */}\n"
        '      <Panel num="06" title="Animations vectorielles" hint="Dessine et anime tes propres formes, flèches, textes et icônes, image par image, comme un pro.">\n'
        '        <VectorPanel format={format} anims={imgs.vectors ?? []} setAnims={(vectors) => set("vectors", vectors)} />\n'
        "      </Panel>",
        "      </Panel>",
    ),
]

with open(FILE, encoding="utf-8") as f:
    text = f.read()
if "VectorPanel" not in text:
    print("ImagesStep.tsx : Déjà retiré (la section n'est pas là)")
    sys.exit(0)

errors = []
for old, new in EDITS:
    if text.count(old) != 1:
        errors.append("texte introuvable → " + old.strip().splitlines()[-1][:70])
    else:
        text = text.replace(old, new, 1)
if errors:
    print("ERREUR, rien n'a été modifié :")
    for e in errors:
        print("  -", e)
    sys.exit(1)

with open(FILE, "w", encoding="utf-8") as f:
    f.write(text)
print("ImagesStep.tsx : OK (section 06 retirée)")