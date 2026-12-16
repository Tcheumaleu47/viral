import os
base = os.path.expanduser("~/viral/src/components/")
flow_path, gen_path = base + "CreateFlow.tsx", base + "steps/GenerateVideo.tsx"
flow = open(flow_path, encoding="utf-8").read()
gen = open(gen_path, encoding="utf-8").read()

flow_changes = [
    ('import GenerateVideo from "./steps/GenerateVideo";\n',
     'import GenerateVideo from "./steps/GenerateVideo";\nimport MusicStep, { AUDIO_DEFAULTS } from "./steps/MusicStep";\nimport type { AudioSettings } from "./steps/MusicStep";\n'),
    ('"voice" | "subtitles" | "media"', '"voice" | "subtitles" | "audio" | "media"'),
    ('  { stage: "subtitles", label: "Sous-titres" },\n',
     '  { stage: "subtitles", label: "Sous-titres" },\n  { stage: "audio", label: "Audio / Musique" },\n'),
    ('  const [subs, setSubs] = useState<SubtitleSettings>(SUBTITLE_DEFAULTS);\n',
     '  const [subs, setSubs] = useState<SubtitleSettings>(SUBTITLE_DEFAULTS);\n  const [audio, setAudio] = useState<AudioSettings>(AUDIO_DEFAULTS);\n'),
    ('      {stage === "media" && <MediaStep',
     '''      {stage === "audio" && <MusicStep script={script} mode={mode} voiceURI={voiceURI} rate={rate} audio={audio} setAudio={setAudio} />}

      {stage === "media" && <MediaStep'''),
    ('''          subs={subs}
        />
      )}
''', '''          subs={subs}
          audio={audio}
        />
      )}
'''),
]
gen_changes = [
    ('import type { SubtitleSettings } from "./SubtitleStep";',
     'import type { SubtitleSettings } from "./SubtitleStep";\nimport type { AudioSettings } from "./MusicStep";'),
    ('  subs: SubtitleSettings;\n', '  subs: SubtitleSettings;\n  audio: AudioSettings;\n'),
    ('media, subs }: GenerateVideoProps', 'media, subs, audio }: GenerateVideoProps'),
    ('''      // 2. Durée de chaque image''', '''      // Musique importée par l'utilisateur
      let musicId: string | null = null;
      if (audio.sound === "file") {
        if (!audio.file) throw new Error("Choisis ton fichier de musique à l'étape Audio, ou une autre option.");
        setSending("Envoi de la musique…");
        musicId = (await readReply(await fetch("/api/story/upload", { method: "POST", body: audio.file }))).id;
      }

      // 2. Durée de chaque image'''),
    ('''            musicVolume: 0,
            voiceVolume: 100,
''', '''            music: musicId,
            libraryMusic: audio.sound === "site" || audio.sound === "ambiance" ? audio.track || null : null,
            musicVolume: audio.sound === "none" ? 0 : audio.musicVolume,
            voiceVolume: audio.voiceVolume,
'''),
]
if "MusicStep" in flow:
    print("Déjà installé, rien à faire.")
elif "SUBTITLE_DEFAULTS" not in flow:
    print("ERREUR : installe d'abord les réglages des sous-titres (patch-styles-page.py).")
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
        print("OK : étape Audio / Musique ajoutée.")