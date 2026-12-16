#!/usr/bin/env python3
# Carte 06 → « Combat animé 2D » : combats « A vs B » animés, vidéo verticale MP4 prête pour TikTok.
# Remplace l'ancienne « Animation vectorielle 2D » (narration) par le nouveau studio de combat.
import os, sys

ROOT = os.path.expanduser("~/viral")
P = {
    "type": os.path.join(ROOT, "src/components/steps/TypeStep.tsx"),
    "flow": os.path.join(ROOT, "src/components/CreateFlow.tsx"),
    "server": os.path.join(ROOT, "server/index.js"),
}
NEEDED = [os.path.join(ROOT, "src/components/fight", n) for n in ("fightRig.ts", "fightArenas.ts", "fightEngine.ts", "fightSfx.ts", "FightStudio.tsx", "fight.css")]
NEEDED.append(os.path.join(ROOT, "server/fight-server.js"))
MARK = {"type": "Combat animé 2D", "flow": "FightStudio", "server": "fight-server.js"}

EDITS = {
    "type": [
        ('    title: "Animation vectorielle 2D",\n    text: "Anime des dessins simples sur ta narration.",',
         '    title: "Combat animé 2D",\n    text: "Crée des combats « A vs B » animés, prêts pour TikTok.",'),
    ],
    "flow": [
        ('import Anim2DStudio from "./anim2d/Anim2DStudio";', 'import FightStudio from "./fight/FightStudio";'),
        ("{vectorOpen && <Anim2DStudio storageKey={`viral-anim2d-${userId}`} onBack={() => setVectorOpen(false)} />}",
         "{vectorOpen && <FightStudio storageKey={`viral-fight-${userId}`} onBack={() => setVectorOpen(false)} />}"),
    ],
    "server": [
        ('import { handleStory } from "./story.js";', 'import { handleStory } from "./story.js";\nimport { handleFight } from "./fight-server.js";'),
        ('      if (req.url.startsWith("/api/story/")) {',
         '      if (route.startsWith("POST /api/fight/")) {\n'
         '        const user = currentUser(req);\n'
         '        if (!user) return send(res, 401, { error: "Connecte-toi pour exporter une vidéo." });\n'
         "        return await handleFight(req, res, user);\n"
         "      }\n\n"
         '      if (req.url.startsWith("/api/story/")) {'),
    ],
}

missing = [n for n in NEEDED if not os.path.exists(n)]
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
    print("(il faut que patch-anim2d.py ait été installé avant)")
    sys.exit(1)
for key, text in out.items():
    with open(P[key], "w", encoding="utf-8") as f:
        f.write(text)
    print(os.path.basename(P[key]) + " : OK")