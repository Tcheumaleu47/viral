import os
base = os.path.expanduser("~/viral/src/components/")
flow_path, gen_path = base + "CreateFlow.tsx", base + "steps/GenerateVideo.tsx"
flow = open(flow_path, encoding="utf-8").read()
gen = open(gen_path, encoding="utf-8").read()

flow_changes = [
    ('import type { SubtitleStyle } from "./steps/SubtitleStep";\n',
     'import { SUBTITLE_DEFAULTS } from "./steps/SubtitleStep";\nimport type { SubtitleSettings } from "./steps/SubtitleStep";\n'),
    ('  const [subtitleStyle, setSubtitleStyle] = useState<SubtitleStyle>("capcut");\n  const [uppercase, setUppercase] = useState(true);\n',
     '  const [subs, setSubs] = useState<SubtitleSettings>(SUBTITLE_DEFAULTS);\n'),
    ('''          subtitleStyle={subtitleStyle}
          setSubtitleStyle={setSubtitleStyle}
          uppercase={uppercase}
          setUppercase={setUppercase}
''', '''          subs={subs}
          setSubs={setSubs}
'''),
    ('''          subtitleStyle={subtitleStyle}
          uppercase={uppercase}
''', '''          subs={subs}
'''),
]
gen_changes = [
    ('import type { SubtitleStyle } from "./SubtitleStep";', 'import type { SubtitleSettings } from "./SubtitleStep";'),
    ('  subtitleStyle: SubtitleStyle;\n  uppercase: boolean;\n', '  subs: SubtitleSettings;\n'),
    ('media, subtitleStyle, uppercase }: GenerateVideoProps', 'media, subs }: GenerateVideoProps'),
    ('''            subtitles: narrated && subtitleStyle !== "none",
            subtitleStyle,
            uppercase,
            subtitleSize: 100,
''', '''            subtitles: narrated && subs.style !== "none",
            subtitleStyle: subs.style,
            uppercase: subs.uppercase,
            subtitleSize: subs.size,
            subtitleFont: subs.font,
            subtitleColor: subs.color,
            highlightColor: subs.highlight,
            subtitleAnim: subs.anim,
'''),
]
if "SUBTITLE_DEFAULTS" in flow:
    print("Déjà installé, rien à faire.")
elif "GenerateVideo" not in flow:
    print("ERREUR : installe d'abord le bouton Générer (patch-generer.py).")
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
        print("OK : réglages des sous-titres branchés.")