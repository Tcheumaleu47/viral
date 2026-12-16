#!/usr/bin/env python3
# Carte 05 « Sous-titres IA » : ouvre le studio de sous-titres et branche le serveur.
import os, sys

ROOT = os.path.expanduser("~/viral")
P = {
    "type": os.path.join(ROOT, "src/components/steps/TypeStep.tsx"),
    "flow": os.path.join(ROOT, "src/components/CreateFlow.tsx"),
    "server": os.path.join(ROOT, "server/index.js"),
}
NEEDED = [os.path.join(ROOT, p) for p in (
    "src/components/subs/SubsStudio.tsx", "src/components/subs/subsEngine.ts", "src/components/subs/subs.css",
    "server/subs-server.js", "public/fonts/Montserrat_900Black.ttf", "public/fonts/Anton_400Regular.ttf")]
MARK = {"type": "onSubs", "flow": "SubsStudio", "server": "subs-server.js"}

EDITS = {
    "type": [
        ("  onVector: () => void;\n}", "  onVector: () => void;\n  onSubs: () => void;\n}"),
        ('    to: "💬",\n    available: false,\n  },', '    to: "💬",\n    available: true,\n    subs: true,\n  },'),
        ("function TypeStep({ onChoose, onStory, onVector }: TypeStepProps) {", "function TypeStep({ onChoose, onStory, onVector, onSubs }: TypeStepProps) {"),
        ('onClick={"story" in type ? onStory : "vector" in type ? onVector : onChoose}>',
         'onClick={"story" in type ? onStory : "vector" in type ? onVector : "subs" in type ? onSubs : onChoose}>'),
    ],
    "flow": [
        ('import FightStudio from "./fight/FightStudio";', 'import FightStudio from "./fight/FightStudio";\nimport SubsStudio from "./subs/SubsStudio";'),
        ('  const [vectorOpen, setVectorOpen] = useState(false); // projet « Animation vectorielle 2D »',
         '  const [vectorOpen, setVectorOpen] = useState(false); // projet « Animation vectorielle 2D »\n  const [subsOpen, setSubsOpen] = useState(false); // projet « Sous-titres IA »'),
        ("    setVectorOpen(false);\n    setReview(false);", "    setVectorOpen(false);\n    setSubsOpen(false);\n    setReview(false);"),
        ("    {vectorOpen && <FightStudio storageKey={`viral-fight-${userId}`} onBack={() => setVectorOpen(false)} />}\n    <div className=\"wizard\" hidden={storyOpen || vectorOpen}>",
         "    {vectorOpen && <FightStudio storageKey={`viral-fight-${userId}`} onBack={() => setVectorOpen(false)} />}\n    {subsOpen && <SubsStudio storageKey={`viral-subs-${userId}`} onBack={() => setSubsOpen(false)} />}\n    <div className=\"wizard\" hidden={storyOpen || vectorOpen || subsOpen}>"),
        ("onVector={() => { setVectorOpen(true); window.scrollTo({ top: 0 }); }} />}",
         "onVector={() => { setVectorOpen(true); window.scrollTo({ top: 0 }); }} onSubs={() => { setSubsOpen(true); window.scrollTo({ top: 0 }); }} />}"),
    ],
    "server": [
        ('import { handleFight } from "./fight-server.js";', 'import { handleFight } from "./fight-server.js";\nimport { handleSubs } from "./subs-server.js";'),
        ('      if (req.url.startsWith("/api/story/")) {',
         '      if (req.url.startsWith("/api/subs/")) {\n'
         '        const user = currentUser(req);\n'
         '        if (!user) return send(res, 401, { error: "Connecte-toi pour créer des sous-titres." });\n'
         "        return await handleSubs(req, res, user);\n"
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
    sys.exit(1)
for key, text in out.items():
    with open(P[key], "w", encoding="utf-8") as f:
        f.write(text)
    print(os.path.basename(P[key]) + " : OK")