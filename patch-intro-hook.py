#!/usr/bin/env python3
# Hook d'intro : titre qui grossit à chaque beat du début de la musique, puis s'arrête quand la musique démarre
import os, sys

ROOT = os.path.expanduser("~/viral")
P = {
    "story": os.path.join(ROOT, "server/story.js"),
    "subs": os.path.join(ROOT, "src/components/steps/SubtitleStep.tsx"),
    "gen": os.path.join(ROOT, "src/components/steps/GenerateVideo.tsx"),
}
NEEDED = ["server/intro-server.js", "src/components/steps/IntroHook.tsx", "src/components/steps/introHook.css"]
MARK = {"story": "function introHookEvents(", "subs": "IntroHook", "gen": "introHook:"}


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


errors = []
for n in NEEDED:
    if not os.path.exists(os.path.join(ROOT, n)):
        errors.append("Fichier manquant : " + n)
if "function markHooks(" not in read(P["story"]):
    errors.append("Lance d'abord patch-hooks.py (les effets d'accroche)")
if errors:
    print("ERREUR, rien n'a été modifié :")
    for e in errors:
        print("  -", e)
    sys.exit(1)

INTRO_CODE = read(os.path.join(ROOT, "server/intro-server.js"))

EDITS = {
    "story": [
        ("function buildAss(settings, rawCaptions, W, H) {\n", INTRO_CODE + "function buildAss(settings, rawCaptions, W, H) {\n"),
        (
            "    hooks: input.subtitleAnim ? readHooks(input.subtitleHooks, userId) : [],",
            "    hooks: input.subtitleAnim ? readHooks(input.subtitleHooks, userId) : [],\n"
            '    introHook: input.subtitleAnim ? readIntroHook(input.introHook, String(input.script || "")) : null,',
        ),
        # pas de retour à la ligne automatique pour les gros mots des effets
        (r"const head = `\\an5\\pos(${W / 2},${y})\\b1\\bord", r"const head = `\\an5\\q2\\pos(${W / 2},${y})\\b1\\bord", "optionnel"),
        ("  hookEvents(settings, hooks, W, H, sub, event);", "  hookEvents(settings, hooks, W, H, sub, event);\n  introHookEvents(settings, W, H, sub, event);"),
        (
            "      const start = settings.title ? Math.max(c.start, introEnd) : c.start; // pas par-dessus le titre",
            "      // pas par-dessus le titre, ni pendant le hook d'intro si l'utilisateur ne veut pas de sous-titres\n"
            "      const start = Math.max(settings.title ? Math.max(c.start, introEnd) : c.start, settings.introHook && !settings.introHook.subtitles ? settings.introHook.end : 0);",
        ),
        (
            "  // 1. Voix et sous-titres\n  let voice = null;",
            "  // Hook d'intro : beats de la musique et moment où il s'arrête\n"
            "  if (settings.introHook) await introHookTimes(settings);\n"
            "  const hookDelay = settings.introHook?.voiceAfter ? settings.introHook.end : 0;\n\n"
            "  // 1. Voix et sous-titres\n  let voice = null;",
        ),
        (
            "voice = await buildVoice(settings, work, settings.voiceAfterIntro ? introSeconds : 0, report);",
            "voice = await buildVoice(settings, work, (settings.voiceAfterIntro ? introSeconds : 0) + hookDelay, report);",
        ),
        (
            "    let cursor = settings.title ? introSeconds : 0;",
            "    let cursor = (settings.title ? introSeconds : 0) + hookDelay;",
        ),
        (
            "const delay = Math.round((settings.voiceAfterIntro ? introSeconds : 0) * 1000);",
            "const delay = Math.round(((settings.voiceAfterIntro ? introSeconds : 0) + hookDelay) * 1000);",
        ),
    ],
    "subs": [
        (
            'import SubtitleHooks, { type SubtitleHook } from "./SubtitleHooks";',
            'import SubtitleHooks, { type SubtitleHook } from "./SubtitleHooks";\nimport IntroHook, { INTRO_HOOK_DEFAULT, type IntroHookSettings } from "./IntroHook";',
        ),
        (
            "  hooks: SubtitleHook[]; // effets d'accroche (mot, lettres ou image qui grossit)\n}",
            "  hooks: SubtitleHook[]; // effets d'accroche (mot, lettres ou image qui grossit)\n  introHook: IntroHookSettings; // titre qui grossit sur le beat au début\n}",
        ),
        ("  marks: [],\n  hooks: [],\n};", "  marks: [],\n  hooks: [],\n  introHook: INTRO_HOOK_DEFAULT,\n};"),
        ("hooks: subs.hooks ?? [] })}", "hooks: subs.hooks ?? [], introHook: subs.introHook ?? INTRO_HOOK_DEFAULT })}"),
        (
            "      {allWords.length > 0 && (\n        <SubtitleHooks",
            "      <IntroHook value={subs.introHook ?? INTRO_HOOK_DEFAULT} onChange={(introHook) => setSubs({ ...subs, introHook })} script={script} />\n\n"
            "      {allWords.length > 0 && (\n        <SubtitleHooks",
        ),
    ],
    "gen": [
        ("            subtitleHooks: hookList,", "            subtitleHooks: hookList,\n            introHook: subs.introHook?.on ? subs.introHook : null,"),
    ],
}

out = {}
for key, edits in EDITS.items():
    text = read(P[key])
    if MARK[key] in text:
        print(os.path.basename(P[key]) + " : Déjà installé")
        continue
    for old, new, *optional in edits:
        if optional and new in text:
            continue  # déjà fait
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