import os
base = os.path.expanduser("~/viral/src/components/")
flow_path, gen_path = base + "CreateFlow.tsx", base + "steps/GenerateVideo.tsx"
flow = open(flow_path, encoding="utf-8").read()
gen = open(gen_path, encoding="utf-8").read()

flow_changes = [
    ('import MediaStep from "./steps/MediaStep";\n',
     'import ImagesStep, { IMAGE_DEFAULTS } from "./steps/ImagesStep";\nimport type { ImageSettings } from "./steps/ImagesStep";\n'),
    ('  { stage: "media", label: "Médias" },', '  { stage: "media", label: "Images" },'),
    ('  const [audio, setAudio] = useState<AudioSettings>(AUDIO_DEFAULTS);\n',
     '  const [audio, setAudio] = useState<AudioSettings>(AUDIO_DEFAULTS);\n  const [imgs, setImgs] = useState<ImageSettings>(IMAGE_DEFAULTS);\n'),
    ('      {stage === "media" && <MediaStep media={media} onAdd={addMedia} onRemove={removeMedia} />}',
     '''      {stage === "media" && (
        <ImagesStep
          script={mode === "none" ? "" : script}
          format={format}
          media={media}
          onAdd={addMedia}
          onRemove={removeMedia}
          onReorder={setMedia}
          imgs={imgs}
          setImgs={setImgs}
        />
      )}'''),
    ('''          audio={audio}
        />''', '''          audio={audio}
          imgs={imgs}
        />'''),
]
gen_changes = [
    ('import type { AudioSettings } from "./MusicStep";',
     'import type { AudioSettings } from "./MusicStep";\nimport { FILTERS, padLogo } from "./ImagesStep";\nimport type { ImageSettings } from "./ImagesStep";'),
    ('  audio: AudioSettings;\n', '  audio: AudioSettings;\n  imgs: ImageSettings;\n'),
    ('media, subs, audio }: GenerateVideoProps', 'media, subs, audio, imgs }: GenerateVideoProps'),
    ("Ajoute au moins une image à l'étape Médias.", "Ajoute au moins une image à l'étape Images."),
    ('images.slice(0, 20).entries()', 'images.slice(0, imgs.count).entries()'),
    ('Math.min(images.length, 20)', 'Math.min(images.length, imgs.count)'),
    ('''      // 2. Durée de chaque image''', '''      // Logo (avec une marge transparente pour rester petit)
      let logoId: string | null = null;
      if (imgs.logo) {
        setSending("Envoi du logo…");
        logoId = (await readReply(await fetch("/api/story/upload", { method: "POST", body: await padLogo(imgs.logo) }))).id;
      }

      // Toutes les places d'images sont remplies : les images se répètent si besoin
      const slots = Array.from({ length: imgs.count }, (_, i) => ids[i % ids.length]);

      // 2. Durée de chaque image'''),
    ('const imageSeconds = Math.min(20, Math.max(0.3, total / ids.length));',
     'const imageSeconds = imgs.timing === "manual" ? imgs.seconds : Math.min(20, Math.max(0.3, total / slots.length));'),
    ('            images: ids,\n', '            images: slots,\n'),
    ('            fit: "cover",\n', '            fit: imgs.fit,\n'),
    ('            look: { brightness: 0, contrast: 1, saturation: 1, sepia: false, vignette: false },\n',
     '''            look: (FILTERS.find((f) => f.id === imgs.filter) ?? FILTERS[0]).look,
            overlay: logoId
              ? { id: logoId, start: 0, fade: 0, height: 20, x: imgs.logoPlace.endsWith("left") ? "left" : "right", y: imgs.logoPlace.startsWith("top") ? "top" : "bottom" }
              : null,
'''),
]
if "ImagesStep" in flow:
    print("Déjà installé, rien à faire.")
elif "MusicStep" not in flow:
    print("ERREUR : installe d'abord l'étape Audio (patch-audio.py).")
else:
    missing = [f"CreateFlow {i + 1}" for i, (o, _) in enumerate(flow_changes) if flow.count(o) != 1]
    missing += [f"GenerateVideo {i + 1}" for i, (o, _) in enumerate(gen_changes) if gen.count(o) != 1]
    if missing:
        print("ERREUR : code attendu introuvable :", ", ".join(missing), ". Rien n'a été modifié.")
    else:
        for o, n in flow_changes:
            flow = flow.replace(o, n)
        for o, n in gen_changes:
            gen = gen.replace(o, n)
        open(flow_path, "w", encoding="utf-8").write(flow)
        open(gen_path, "w", encoding="utf-8").write(gen)
        print("OK : étape Images installée.")