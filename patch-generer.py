import os
p = os.path.expanduser("~/viral/src/components/CreateFlow.tsx")
s = open(p, encoding="utf-8").read()
changes = [
    ('import SubtitleStep from "./steps/SubtitleStep";\n',
     'import SubtitleStep from "./steps/SubtitleStep";\nimport GenerateVideo from "./steps/GenerateVideo";\n'),
    ('''          onGoToMedia={() => goTo("media")}
        />
      )}
''', '''          onGoToMedia={() => goTo("media")}
        />
      )}

      {stage === "montage" && (
        <GenerateVideo
          script={script}
          mode={mode}
          voiceURI={voiceURI}
          rate={rate}
          format={format}
          media={media}
          subtitleStyle={subtitleStyle}
          uppercase={uppercase}
        />
      )}
'''),
]
if "GenerateVideo" in s:
    print("Déjà installé, rien à faire.")
elif "SubtitleStep" not in s:
    print("ERREUR : installe d'abord l'étape Sous-titres (patch-soustitres.py).")
elif any(s.count(old) != 1 for old, _ in changes):
    print("ERREUR : le code attendu n'a pas été trouvé. Rien n'a été modifié.")
else:
    for old, new in changes:
        s = s.replace(old, new)
    open(p, "w", encoding="utf-8").write(s)
    print("OK : bouton Générer la vidéo ajouté.")