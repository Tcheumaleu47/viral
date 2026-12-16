import os
p = os.path.expanduser("~/viral/src/components/steps/TypeStep.tsx")
s = open(p, encoding="utf-8").read()
changes = [
    ('''interface TypeStepProps {''', '''import TypeIllus from "./TypeIllus";

interface TypeStepProps {'''),
    ('''            <div className="wizard-illus" aria-hidden="true">
              <span>{type.from}</span>
              <i>→</i>
              <span>{type.to}</span>
            </div>''', '''            <TypeIllus title={type.title} />'''),
]
if "<TypeIllus" in s:
    print("Déjà installé, rien à faire.")
elif not os.path.exists(os.path.expanduser("~/viral/src/components/steps/TypeIllus.tsx")):
    print("ERREUR : crée d'abord TypeIllus.tsx.")
else:
    missing = [i + 1 for i, (old, _) in enumerate(changes) if s.count(old) != 1]
    if missing:
        print("ERREUR : code attendu introuvable (morceaux", missing, "). Rien n'a été modifié.")
    else:
        for old, new in changes:
            s = s.replace(old, new)
        open(p, "w", encoding="utf-8").write(s)
        print("OK : vraies illustrations installées sur l'étape Type.")