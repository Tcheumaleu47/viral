import os
p = os.path.expanduser("~/viral/src/components/steps/ScenesStep.tsx")
s = open(p, encoding="utf-8").read()
changes = [
    # 1. Choix de l'aperçu : exemple animé ou mes images
    ('''  const [tab, setTab] = useState(0);\n''',
     '''  const [tab, setTab] = useState(0);
  const [demo, setDemo] = useState(true);\n''', 1),
    ('''Scène {tab + 1} / 4</p>\n''',
     '''Scène {tab + 1} / 4</p>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 4 }}>
        <span style={{ color: "#a5a8c0", fontSize: 13 }}>Aperçu :</span>
        <button style={{ ...chip, ...(demo ? chipOn : {}) }} aria-pressed={demo} onClick={() => setDemo(true)}>🎞️ Exemple animé</button>
        <button style={{ ...chip, ...(!demo ? chipOn : {}), ...(images.length ? {} : { opacity: 0.5, cursor: "not-allowed" }) }} aria-pressed={!demo} disabled={!images.length} onClick={() => setDemo(false)}>
          🖼️ Avec mes images
        </button>
      </div>\n''', 1),
    # 2. Chaque carte reçoit le choix
    ('''<Preview images={images}''', '''<Preview demo={demo || images.length === 0} images={images}''', 2),
    ('''function Preview({ images, kind, vertical, transition }: { images: MediaItem[];''',
     '''function Preview({ demo, images, kind, vertical, transition }: { demo: boolean; images: MediaItem[];''', 1),
    # 3. Exemple animé : le GIF du dossier public/scenes
    ('''      {image ? (\n        <img key=''',
     '''      {demo ? (
        <img src={`${import.meta.env.BASE_URL}scenes/${kind}.gif`} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      ) : image ? (\n        <img key=''', 1),
    ('''{image && transition !== "cut"''', '''{!demo && image && transition !== "cut"''', 1),
]
if "scenes/${kind}.gif" in s:
    print("Déjà installé, rien à faire.")
else:
    missing = [i + 1 for i, (old, _, n) in enumerate(changes) if s.count(old) != n]
    if missing:
        print("ERREUR : code attendu introuvable (morceaux", missing, "). Rien n'a été modifié.")
    else:
        for old, new, _ in changes:
            s = s.replace(old, new)
        open(p, "w", encoding="utf-8").write(s)
        print("OK : aperçus animés installés dans l'étape Scènes.")