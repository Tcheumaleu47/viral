#!/usr/bin/env python3
# Effets d'accroche dans les sous-titres (mot / lettres / image, boom ou doux) + détourage d'image
import os, sys

ROOT = os.path.expanduser("~/viral")
P = {
    "story": os.path.join(ROOT, "server/story.js"),
    "index": os.path.join(ROOT, "server/index.js"),
    "subs": os.path.join(ROOT, "src/components/steps/SubtitleStep.tsx"),
    "gen": os.path.join(ROOT, "src/components/steps/GenerateVideo.tsx"),
}
NEEDED = ["server/hooks-server.js", "server/removeBg.js", "src/components/steps/SubtitleHooks.tsx", "src/components/steps/subtitleHooks.css"]
MARK = {"story": "function markHooks(", "index": "handleRemoveBg", "subs": "SubtitleHooks", "gen": "subtitleHooks:"}


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


errors = []
for n in NEEDED:
    if not os.path.exists(os.path.join(ROOT, n)):
        errors.append("Fichier manquant : " + n)
if errors:
    print("ERREUR, rien n'a été modifié :")
    for e in errors:
        print("  -", e)
    sys.exit(1)

HOOK_CODE = read(os.path.join(ROOT, "server/hooks-server.js"))

EDITS = {
    "story": [
        (
            '    script: markWords(String(input.script || "").trim().slice(0, 12_000), input.subtitleAnim ? input.wordMarks : null),',
            '    script: markHooks(\n'
            '      markWords(String(input.script || "").trim().slice(0, 12_000), input.subtitleAnim ? input.wordMarks : null),\n'
            "      input.subtitleAnim ? input.subtitleHooks : null,\n"
            "    ),\n"
            "    hooks: input.subtitleAnim ? readHooks(input.subtitleHooks, userId) : [],",
        ),
        (
            'await synthesizeVoice(sentence.replace(MARKS, ""), ',
            'await synthesizeVoice(sentence.replace(MARKS, "").replace(HOOK_MARKS, ""), ',
        ),
        ("function buildAss(settings, captions, W, H) {\n", HOOK_CODE + "function buildAss(settings, rawCaptions, W, H) {\n  const { captions, hooks } = extractHooks(settings, rawCaptions);\n"),
        ('  return lines.join("\\n") + "\\n";\n}', '  hookEvents(settings, hooks, W, H, sub, event);\n  return lines.join("\\n") + "\\n";\n}'),
        (
            '  fs.writeFileSync(path.join(work, "text.ass"), buildAss(settings, captions, W, H));',
            '  fs.writeFileSync(path.join(work, "text.ass"), buildAss(settings, captions, W, H));\n'
            "  const hookLayers = settings.hooks.length ? await prepareHookImages(settings, extractHooks(settings, captions).hooks, work, W, H) : [];",
        ),
        (
            '  const pad = settings.format === "band" ? ",pad=1080:1920:0:656:black" : "";',
            "  // Images des effets d'accroche, par-dessus la vidéo et sous les sous-titres\n"
            "  for (const layer of hookLayers) {\n"
            '    inputs.push("-loop", "1", "-framerate", String(FPS), "-t", layer.seconds.toFixed(3), "-i", layer.file);\n'
            "    graph.push(`[${count}:v]${layer.filter}[hk${count}]`);\n"
            "    graph.push(`[${current}][hk${count}]overlay=x='(W-w)/2':y='${layer.y}-h/2':eval=frame:eof_action=pass[withhook${count}]`);\n"
            "    current = `withhook${count}`;\n"
            "    count++;\n"
            "  }\n\n"
            '  const pad = settings.format === "band" ? ",pad=1080:1920:0:656:black" : "";',
        ),
    ],
    "index": [
        ('import { handleLocalTts } from "./localTts.js";', 'import { handleRemoveBg } from "./removeBg.js";\nimport { handleLocalTts } from "./localTts.js";'),
        (
            '      if (route === "GET /api/eleven/voices") {',
            '      if (route === "POST /api/remove-bg") {\n'
            '        if (!currentUser(req)) return send(res, 401, { error: "Connecte-toi pour détourer une image." });\n'
            "        return await handleRemoveBg(req, res);\n"
            "      }\n\n"
            '      if (route === "GET /api/eleven/voices") {',
        ),
    ],
    "subs": [
        ('import type { Format } from "../../types";', 'import type { Format } from "../../types";\nimport SubtitleHooks, { type SubtitleHook } from "./SubtitleHooks";'),
        (
            "  marks: number[]; // mise en forme de chaque mot du texte (voir MARK_BUTTONS)\n}",
            "  marks: number[]; // mise en forme de chaque mot du texte (voir MARK_BUTTONS)\n  hooks: SubtitleHook[]; // effets d'accroche (mot, lettres ou image qui grossit)\n}",
        ),
        ("  marks: [],\n};", "  marks: [],\n  hooks: [],\n};"),
        ("onClick={() => setSubs({ ...t.subs, marks: subs.marks })}", "onClick={() => setSubs({ ...t.subs, marks: subs.marks, hooks: subs.hooks ?? [] })}"),
        (
            "    </section>\n  );\n}",
            "      {allWords.length > 0 && (\n"
            "        <SubtitleHooks\n"
            "          words={allWords}\n"
            "          format={format}\n"
            "          color={subs.highlight}\n"
            "          font={subs.font}\n"
            "          hooks={subs.hooks ?? []}\n"
            "          setHooks={(hooks) => setSubs({ ...subs, hooks })}\n"
            "        />\n"
            "      )}\n"
            "    </section>\n  );\n}",
        ),
    ],
    "gen": [
        ('import type { ScenePlan } from "./ScenesStep";', 'import type { ScenePlan } from "./ScenesStep";\nimport { getFile } from "./flowStore";'),
        (
            "      // 3. Lancement de la fabrication\n",
            "      // Effets d'accroche : on envoie leurs images (détourées ou non)\n"
            "      const hookList: { word: number; target: string; effect: string; seconds: number; image: string | null }[] = [];\n"
            "      for (const h of narrated ? subs.hooks ?? [] : []) {\n"
            "        let image: string | null = null;\n"
            '        if (h.target === "image") {\n'
            "          const file = h.image ? await getFile(h.image).catch(() => undefined) : undefined;\n"
            "          if (!file) continue; // pas d'image : cet effet est ignoré\n"
            '          setSending("Envoi des images d\'accroche…");\n'
            '          image = (await readReply(await fetch("/api/story/upload", { method: "POST", body: file }))).id;\n'
            "        }\n"
            "        hookList.push({ word: h.word, target: h.target, effect: h.effect, seconds: h.seconds, image });\n"
            "      }\n\n"
            "      // 3. Lancement de la fabrication\n",
        ),
        ("            wordMarks: subs.marks,", "            wordMarks: subs.marks,\n            subtitleHooks: hookList,"),
    ],
}

out = {}
for key, edits in EDITS.items():
    text = read(P[key])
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