import os
base = os.path.expanduser("~/viral/src/components/")
flow_path, gen_path = base + "CreateFlow.tsx", base + "steps/GenerateVideo.tsx"
flow = open(flow_path, encoding="utf-8").read()
gen = open(gen_path, encoding="utf-8").read()

flow_changes = [
    ('import type { ImageSettings } from "./steps/ImagesStep";\n',
     'import type { ImageSettings } from "./steps/ImagesStep";\nimport ScenesStep, { PLAN_DEFAULTS } from "./steps/ScenesStep";\nimport type { ScenePlan } from "./steps/ScenesStep";\n'),
    ('"media" | "montage"', '"media" | "scenes" | "montage"'),
    ('  { stage: "media", label: "Images" },\n', '  { stage: "media", label: "Images" },\n  { stage: "scenes", label: "Scènes" },\n'),
    ('  const [imgs, setImgs] = useState<ImageSettings>(IMAGE_DEFAULTS);\n',
     '  const [imgs, setImgs] = useState<ImageSettings>(IMAGE_DEFAULTS);\n  const [plan, setPlan] = useState<ScenePlan>(PLAN_DEFAULTS);\n'),
    ('''          setImgs={setImgs}
        />
      )}''', '''          setImgs={setImgs}
        />
      )}

      {stage === "scenes" && (
        <ScenesStep
          plan={plan}
          setPlan={setPlan}
          media={media}
          format={format}
          script={script}
          rate={rate}
          narrated={mode !== "none" && script.trim().length > 0}
        />
      )}'''),
    ('''          imgs={imgs}
        />''', '''          imgs={imgs}
          plan={plan}
        />'''),
]
gen_changes = [
    ('import { FILTERS, padLogo } from "./ImagesStep";', 'import { EDIT_DEFAULT, FILTERS, padLogo } from "./ImagesStep";'),
    ('import type { ImageSettings } from "./ImagesStep";', 'import type { ImageSettings } from "./ImagesStep";\nimport type { ScenePlan } from "./ScenesStep";'),
    ('  imgs: ImageSettings;\n', '  imgs: ImageSettings;\n  plan: ScenePlan;\n'),
    ('audio, imgs }: GenerateVideoProps', 'audio, imgs, plan }: GenerateVideoProps'),
    ('      const slots = Array.from(', '      const used = images.slice(0, imgs.count);\n      const slots = Array.from('),
    ('            images: slots,\n', '''            images: slots,
            plan,
            edits: slots.map((_, i) => imgs.edits[used[i % used.length].id] ?? EDIT_DEFAULT),
'''),
]
if "ScenesStep" in flow:
    print("Déjà installé, rien à faire.")
elif "ImagesStep" not in flow:
    print("ERREUR : installe d'abord l'étape Images (patch-images.py).")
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
        print("OK : étape Scènes installée.")