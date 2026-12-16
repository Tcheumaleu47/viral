#!/usr/bin/env python3
# Montage : le récapitulatif et l'aperçu prennent en compte tous les nouveaux réglages
# (analyse du script, voix ElevenLabs, hook d'intro, effets d'accroche, logo détouré, images indépendantes et leur couleur)
import os, sys

ROOT = os.path.expanduser("~/viral")
S = os.path.join(ROOT, "src/components/steps")
P = {
    "recap": os.path.join(S, "MontageRecap.tsx"),
    "preview": os.path.join(S, "VideoPreview.tsx"),
    "flow": os.path.join(ROOT, "src/components/CreateFlow.tsx"),
}
MARK = {"recap": "analyzeScript", "preview": "PreviewHooks", "flow": "<MontageRecap\n          format={format}\n          platform={platform}"}


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


errors = []
needed = {
    "PreviewExtras.tsx": os.path.join(S, "PreviewExtras.tsx"),
    "scriptAnalysis.ts (patch-analyse.py)": os.path.join(S, "scriptAnalysis.ts"),
    "IntroHook.tsx (patch-intro-hook.py)": os.path.join(S, "IntroHook.tsx"),
    "CutoutsPanel.tsx (patch-cutouts.py)": os.path.join(S, "CutoutsPanel.tsx"),
}
for name, path in needed.items():
    if not os.path.exists(path):
        errors.append("Fichier manquant : " + name)
if os.path.exists(os.path.join(S, "SubtitleStep.tsx")) and "introHook: IntroHookSettings" not in read(os.path.join(S, "SubtitleStep.tsx")):
    errors.append("Lance d'abord patch-hooks.py puis patch-intro-hook.py")
if os.path.exists(os.path.join(S, "CutoutsPanel.tsx")) and "tint?:" not in read(os.path.join(S, "CutoutsPanel.tsx")):
    errors.append("Lance d'abord patch-cutout-tint.py")
if errors:
    print("ERREUR, rien n'a été modifié :")
    for e in errors:
        print("  -", e)
    sys.exit(1)

EDITS = {
    "recap": [
        (
            'import type { CSSProperties, ReactNode } from "react";\nimport type { Format, MediaItem } from "../../types";',
            'import { useEffect, useState } from "react";\n'
            'import type { CSSProperties, ReactNode } from "react";\n'
            'import type { Format, MediaItem, Platform } from "../../types";\n'
            'import { LEVELS, analyzeScript } from "./scriptAnalysis";',
        ),
        ("interface MontageRecapProps {\n  format: Format;", "interface MontageRecapProps {\n  format: Format;\n  platform?: Platform;"),
        (
            "function MontageRecap({ format, script, mode, voiceURI, rate, subs, audio, imgs, plan, media, onEdit }: MontageRecapProps) {",
            "function MontageRecap({ format, platform, script, mode, voiceURI, rate, subs, audio, imgs, plan, media, onEdit }: MontageRecapProps) {",
        ),
        (
            "  const images = media.filter((m) => m.kind === \"image\").length;",
            "  const images = media.filter((m) => m.kind === \"image\").length;\n"
            "  const analysis = narrated ? analyzeScript(script, platform ?? \"TikTok\", rate) : null;\n"
            "  const cutouts = imgs.cutouts ?? [];\n"
            "  const hooks = subs.hooks ?? [];\n\n"
            "  // Nom de la voix ElevenLabs (la liste est déjà en mémoire sur le serveur)\n"
            "  const [elevenName, setElevenName] = useState(\"\");\n"
            "  useEffect(() => {\n"
            "    if (!voice.startsWith(\"el:\")) return;\n"
            "    let alive = true;\n"
            "    fetch(\"/api/eleven/voices\")\n"
            "      .then((r) => r.json())\n"
            "      .then((data: { voices?: { id: string; name: string }[] }) => {\n"
            "        const found = data.voices?.find((v) => \"el:\" + v.id === voice);\n"
            "        if (alive) setElevenName(found ? found.name.split(/\\s+[-–—|(]/)[0] : \"\");\n"
            "      })\n"
            "      .catch(() => {});\n"
            "    return () => {\n"
            "      alive = false;\n"
            "    };\n"
            "  }, [voice]);\n"
            "  const voiceName = voice.startsWith(\"el:\") ? `${elevenName || \"Voix\"} (ElevenLabs)` : voice || \"par défaut\";",
        ),
        (
            '              <em style={quote}>« {script.trim().slice(0, 90)}{script.trim().length > 90 ? "…" : ""} »</em>',
            '              <em style={quote}>« {script.trim().slice(0, 90)}{script.trim().length > 90 ? "…" : ""} »</em>\n'
            "              {analysis && (\n"
            "                <span style={{ ...sub, color: LEVELS[analysis.level].color, fontWeight: 700 }}>\n"
            "                  {LEVELS[analysis.level].emoji} Analyse : {analysis.score}/100 · {LEVELS[analysis.level].label}\n"
            "                </span>\n"
            "              )}",
        ),
        (
            '{narrated ? `${voice || "par défaut"} · vitesse ${rate}` : "Pas de voix (sans texte)"}',
            '{narrated ? `${voiceName} · vitesse ${rate}` : "Pas de voix (sans texte)"}',
        ),
        (
            '        </Card>\n        <Card icon="🎵"',
            "          {subs.introHook?.on && (\n"
            "            <span style={sub}>\n"
            "              🎬 Hook d'intro « {(subs.introHook.text.trim() || script.trim().split(/\\s+/).slice(0, 3).join(\" \")).toLocaleUpperCase(\"fr-FR\")} » ·{\" \"}\n"
            "              {subs.introHook.effect === \"boom\" ? \"boom sur le beat\" : \"doux\"} ·{\" \"}\n"
            "              {subs.introHook.length === \"auto\" ? \"jusqu'au démarrage de la musique\" : `${subs.introHook.length} temps`}\n"
            "              {subs.introHook.subtitles ? \" · avec sous-titres\" : \" · sans sous-titres\"}\n"
            "            </span>\n"
            "          )}\n"
            "          {hooks.length > 0 && (\n"
            "            <span style={sub}>\n"
            "              🪝 {hooks.length} effet(s) d'accroche :{\" \"}\n"
            "              {hooks\n"
            "                .map((h) => `${script.trim().split(/\\s+/)[h.word] ?? \"?\"} (${h.target === \"image\" ? \"image\" : h.target === \"letters\" ? \"lettres\" : \"mot\"}, ${h.effect === \"boom\" ? \"boom\" : \"doux\"})`)\n"
            "                .join(\", \")}\n"
            "            </span>\n"
            "          )}\n"
            '        </Card>\n        <Card icon="🎵"',
        ),
        (
            '{imgs.logo ? " · logo" : ""}</span>',
            '{imgs.logo ? (imgs.logo.name.startsWith("detoure") ? " · logo détouré" : " · logo") : ""}</span>\n'
            "          {cutouts.length > 0 && (\n"
            "            <span style={sub}>\n"
            "              🧍 {cutouts.length} image(s) indépendante(s)\n"
            "              {cutouts.some((c) => c.cut) ? ` · ${cutouts.filter((c) => c.cut).length} détourée(s)` : \"\"}\n"
            "            </span>\n"
            "          )}",
        ),
    ],
    "preview": [
        (
            'import type { Beat } from "./beats";',
            'import type { Beat } from "./beats";\nimport { EXTRA_KEYFRAMES, PreviewCutouts, PreviewHooks, introTimeline } from "./PreviewExtras";',
        ),
        (
            "interface Word { text: string; start: number; end: number; flags: number; group: number }",
            "interface Word { text: string; start: number; end: number; flags: number; group: number; index: number }",
        ),
        ("flags: marks[index++] ?? 0, group });", "flags: marks[index] ?? 0, group, index: index++ });"),
        ("  const startedAt = useRef(0);", "  const startedAt = useRef(0);\n  const voiceTimer = useRef(0); // la voix démarre après le hook d'intro"),
        (
            "  const total = narrated ? duration + 0.8 : Math.max(5, imgs.count * imgs.seconds);",
            "  // Hook d'intro : la voix peut commencer après lui\n"
            "  const intro = introTimeline(subs, script, beat);\n"
            "  const hookDelay = intro && intro.voiceAfter && narrated ? intro.end : 0;\n"
            "  const total = narrated ? hookDelay + duration + 0.8 : Math.max(5, imgs.count * imgs.seconds, intro ? intro.end + 1 : 0);",
        ),
        (
            "    () => (narrated && subs.style !== \"none\" ? buildWords(subs.uppercase ? script.toLocaleUpperCase(\"fr-FR\") : script, subs.marks, subs.style, duration) : []),\n"
            "    [narrated, subs.style, subs.uppercase, subs.marks, script, duration]",
            "    () =>\n"
            "      (narrated ? buildWords(subs.uppercase ? script.toLocaleUpperCase(\"fr-FR\") : script, subs.marks, subs.style === \"none\" ? \"classic\" : subs.style, duration) : []).map((w) => ({\n"
            "        ...w,\n"
            "        start: w.start + hookDelay,\n"
            "        end: w.end + hookDelay,\n"
            "      })),\n"
            "    [narrated, subs.style, subs.uppercase, subs.marks, script, duration, hookDelay]",
        ),
        (
            "    if (!musicUrl || !plan.beatSync) return;",
            "    if (!musicUrl || !(plan.beatSync || subs.introHook?.on)) return;",
        ),
        ("  }, [musicUrl, plan.beatSync]);", "  }, [musicUrl, plan.beatSync, subs.introHook?.on]);"),
        (
            "      voiceAudio.current.currentTime = Math.min(at, duration);\n      voiceAudio.current.play().catch(() => {});",
            "      const v = voiceAudio.current;\n"
            "      window.clearTimeout(voiceTimer.current);\n"
            "      if (at >= hookDelay) {\n"
            "        v.currentTime = Math.min(at - hookDelay, duration);\n"
            "        v.play().catch(() => {});\n"
            "      } else {\n"
            "        v.pause();\n"
            "        v.currentTime = 0;\n"
            "        voiceTimer.current = window.setTimeout(() => v.play().catch(() => {}), (hookDelay - at) * 1000);\n"
            "      }",
        ),
        (
            "    voiceAudio.current?.pause();\n    musicAudio.current?.pause();\n    setPlaying(false);",
            "    window.clearTimeout(voiceTimer.current);\n    voiceAudio.current?.pause();\n    musicAudio.current?.pause();\n    setPlaying(false);",
        ),
        (
            "  const current = words.find((w) => time >= w.start && time < w.end) ?? null;",
            "  const subsHidden = subs.style === \"none\" || (intro !== null && !intro.subtitles && time < intro.end);\n"
            "  const current = subsHidden ? null : words.find((w) => time >= w.start && time < w.end) ?? null;",
        ),
        ("      <style>{KEYFRAMES}</style>", "      <style>{KEYFRAMES + EXTRA_KEYFRAMES}</style>"),
        (
            "          {hookOn && <span",
            "          <PreviewCutouts time={time} total={total} imgs={imgs} vertical={vertical} />\n"
            "          {hookOn && <span",
        ),
        (
            "          {logoUrl && <img src={logoUrl} alt=\"\" style={{ ...logo, ...logoSpot(imgs.logoPlace) }} />}",
            "          {logoUrl && <img src={logoUrl} alt=\"\" style={{ ...logo, ...logoSpot(imgs.logoPlace) }} />}\n"
            "          <PreviewHooks time={time} words={words} subs={subs} intro={intro} vertical={vertical} />",
        ),
        (
            "            {plan.beatSync && musicUrl && <li>🥁",
            "            {intro && (\n"
            "              <li>\n"
            "                🎬 Hook d'intro : {intro.beats.length} temps · {intro.end.toFixed(1)} s\n"
            "                {intro.approx ? \" (dans la vidéo, le serveur trouve le vrai démarrage de la musique)\" : \"\"}\n"
            "              </li>\n"
            "            )}\n"
            "            {(subs.hooks?.length ?? 0) > 0 && <li>🪝 {subs.hooks.length} effet(s) d'accroche</li>}\n"
            "            {(imgs.cutouts?.length ?? 0) > 0 && <li>🧍 {imgs.cutouts.length} image(s) indépendante(s)</li>}\n"
            "            {plan.beatSync && musicUrl && <li>🥁",
        ),
    ],
    "flow": [
        ("        <MontageRecap\n          format={format}", "        <MontageRecap\n          format={format}\n          platform={platform}"),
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