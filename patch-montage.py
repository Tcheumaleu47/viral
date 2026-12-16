import os
base = os.path.expanduser("~/viral/src/components/")
flow_path, img_path = base + "CreateFlow.tsx", base + "steps/ImagesStep.tsx"
flow = open(flow_path, encoding="utf-8").read()
img = open(img_path, encoding="utf-8").read()
flow_changes = [
    ('''import MontageStep from "./steps/MontageStep";\n''',
     '''import MontageRecap from "./steps/MontageRecap";\nimport VideoPreview from "./steps/VideoPreview";\n'''),
    # L'ancien montage (timeline non utilisée par la génération) est remplacé par le récapitulatif et l'aperçu
    ('''      {stage === "montage" && (
        <MontageStep
          format={format}
          platform={platform}
          script={script}
          mode={mode}
          rate={rate}
          media={media}
          timeline={timeline}
          setTimeline={setTimeline}
          onGoToMedia={() => goTo("media")}
        />
      )}''',
     '''      {stage === "montage" && (
        <MontageRecap
          format={format}
          script={script}
          mode={mode}
          voiceURI={voiceURI}
          rate={rate}
          subs={subs}
          audio={audio}
          imgs={imgs}
          plan={plan}
          media={media}
          onEdit={(target) => goTo(target)}
        />
      )}

      {stage === "montage" && (
        <VideoPreview
          script={script}
          mode={mode}
          voiceURI={voiceURI}
          rate={rate}
          format={format}
          media={media}
          subs={subs}
          audio={audio}
          imgs={imgs}
          plan={plan}
        />
      )}'''),
]
img_old = "function EditedImage("
missing_files = [f for f in ("MontageRecap.tsx", "VideoPreview.tsx") if not os.path.exists(base + "steps/" + f)]
if "<MontageRecap" in flow:
    print("Déjà installé, rien à faire.")
elif missing_files:
    print("ERREUR : crée d'abord", " et ".join(missing_files))
else:
    missing = [i + 1 for i, (o, _) in enumerate(flow_changes) if flow.count(o) != 1]
    if missing or (img.count(img_old) != 1 and "export function EditedImage(" not in img):
        print("ERREUR : code attendu introuvable (morceaux", missing, "). Rien n'a été modifié.")
    else:
        for o, n in flow_changes:
            flow = flow.replace(o, n)
        if "export function EditedImage(" not in img:
            img = img.replace(img_old, "export " + img_old)
        open(flow_path, "w", encoding="utf-8").write(flow)
        open(img_path, "w", encoding="utf-8").write(img)
        print("OK : récapitulatif et aperçu installés dans le Montage.")