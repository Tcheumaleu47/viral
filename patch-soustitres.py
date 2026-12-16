import os
p = os.path.expanduser("~/viral/src/components/CreateFlow.tsx")
s = open(p, encoding="utf-8").read()
changes = [
    ('import FormatStep from "./steps/FormatStep";\n',
     'import FormatStep from "./steps/FormatStep";\nimport SubtitleStep from "./steps/SubtitleStep";\nimport type { SubtitleStyle } from "./steps/SubtitleStep";\n'),
    ('type Stage = "type" | "format" | "script" | "voice" | "media" | "montage";',
     'type Stage = "type" | "format" | "script" | "voice" | "subtitles" | "media" | "montage";'),
    ('  { stage: "voice", label: "Voix" },\n',
     '  { stage: "voice", label: "Voix" },\n  { stage: "subtitles", label: "Sous-titres" },\n'),
    ('  const [rate, setRate] = useState(1);\n',
     '  const [rate, setRate] = useState(1);\n  const [subtitleStyle, setSubtitleStyle] = useState<SubtitleStyle>("capcut");\n  const [uppercase, setUppercase] = useState(true);\n'),
    ('      <ol className="wizard-steps">',
     '      <ol className="wizard-steps" style={{ gridTemplateColumns: `repeat(${STEPS.length}, minmax(0, 1fr))` }}>'),
    ('      {stage === "media" && <MediaStep',
     '''      {stage === "subtitles" && (
        <SubtitleStep
          script={mode === "none" ? "" : script}
          format={format}
          subtitleStyle={subtitleStyle}
          setSubtitleStyle={setSubtitleStyle}
          uppercase={uppercase}
          setUppercase={setUppercase}
        />
      )}

      {stage === "media" && <MediaStep'''),
]
if "SubtitleStep" in s:
    print("Déjà installé, rien à faire.")
elif any(s.count(old) != 1 for old, _ in changes):
    print("ERREUR : le code attendu n'a pas été trouvé. Rien n'a été modifié.")
else:
    for old, new in changes:
        s = s.replace(old, new)
    open(p, "w", encoding="utf-8").write(s)
    print("OK : étape Sous-titres ajoutée.")