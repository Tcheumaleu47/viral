#!/usr/bin/env python3
# Étape Script : vraies durées max + analyse du script (Excellent / Bon / Moyen / Mauvais) + version améliorée
import os, sys

ROOT = os.path.expanduser("~/viral")
P = {
    "shared": os.path.join(ROOT, "src/components/steps/shared.ts"),
    "script": os.path.join(ROOT, "src/components/steps/ScriptStep.tsx"),
    "flow": os.path.join(ROOT, "src/components/CreateFlow.tsx"),
    "server": os.path.join(ROOT, "server/index.js"),
}
NEEDED = ["scriptAnalysis.ts", "ScriptReview.tsx", "scriptReview.css"]


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


IMPROVE_FN = r'''// Améliore un script existant (étape Script → « Version améliorée »)
async function improveScript(input, res) {
  if (!KEY || !KEY.startsWith("sk-ant-")) {
    return send(res, 500, { error: "Ajoute ANTHROPIC_API_KEY dans le fichier .env pour recevoir une version améliorée." });
  }
  const script = String(input.script || "").trim().slice(0, 12000);
  if (script.split(/\s+/).length < 3) return send(res, 400, { error: "Écris d'abord ton script." });

  const platform = String(input.platform || "TikTok").slice(0, 30);
  const ideal = { TikTok: [21, 60], Instagram: [30, 90], YouTube: [15, 60] }[platform] || [21, 60];
  const rate = Math.min(Math.max(Number(input.rate) || 1, 0.5), 2);
  const current = (script.split(/\s+/).length / 150) * 60 / rate;
  const target = Math.min(Math.max(current, ideal[0]), ideal[1]);
  const words = Math.round((target * rate * 150) / 60);
  const tips = (Array.isArray(input.tips) ? input.tips : []).map((t) => String(t).slice(0, 300)).slice(0, 8);

  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: "claude-haiku-5-5",
        max_tokens: 1500,
        system:
          "Tu améliores des scripts de vidéos courtes destinés à être lus par une voix de synthèse. " +
          "Garde le sujet, les faits et la langue du script d'origine. " +
          "Première phrase : une accroche très courte et percutante (question, chiffre ou promesse). " +
          "Phrases courtes (8 à 14 mots), tutoiement, rythme rapide, une idée par phrase. " +
          "Termine par un appel à l'action clair (commentaire, abonnement ou enregistrement). " +
          "Pas d'émojis, pas de hashtags, pas de liens, pas de titre, pas de didascalies. " +
          "Réponds uniquement avec le texte à lire à voix haute.",
        messages: [
          {
            role: "user",
            content:
              `Plateforme : ${platform}\nLongueur visée : environ ${words} mots.\n` +
              (tips.length ? `Points à corriger :\n- ${tips.join("\n- ")}\n` : "") +
              `\nScript à améliorer :\n"""\n${script}\n"""`,
          },
        ],
      }),
    });
    const data = await r.json();
    if (!r.ok) {
      console.error("Erreur API :", r.status, data);
      return send(res, 502, { error: "L'API a refusé la demande (clé, crédits ou limite)." });
    }
    const text = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
    if (!text) return send(res, 502, { error: "Aucune proposition reçue." });
    return send(res, 200, { script: text });
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: "Impossible de joindre l'API." });
  }
}

'''

EDITS = {
    "shared": [
        (
            'export const PLATFORMS: { value: Platform; label: string; maxSeconds: number }[] = [\n'
            '  { value: "TikTok", label: "TikTok", maxSeconds: 60 },\n'
            '  { value: "Instagram", label: "Instagram Reels", maxSeconds: 90 },\n'
            '  { value: "YouTube", label: "YouTube Shorts", maxSeconds: 60 },\n'
            '];',
            '// maxSeconds = limite de la plateforme ; idealMin / idealMax = durée qui marche le mieux\n'
            'export const PLATFORMS: { value: Platform; label: string; maxSeconds: number; idealMin: number; idealMax: number }[] = [\n'
            '  { value: "TikTok", label: "TikTok", maxSeconds: 600, idealMin: 21, idealMax: 60 },\n'
            '  { value: "Instagram", label: "Instagram Reels", maxSeconds: 180, idealMin: 30, idealMax: 90 },\n'
            '  { value: "YouTube", label: "YouTube Shorts", maxSeconds: 180, idealMin: 15, idealMax: 60 },\n'
            '];',
        ),
    ],
    "script": [
        (
            "≈ {formatDuration(duration)} / {platformInfo.maxSeconds} s conseillées",
            "≈ {formatDuration(duration)} · idéal {platformInfo.idealMin}–{platformInfo.idealMax} s · max {formatDuration(platformInfo.maxSeconds)}",
        ),
        (
            "Ton script dépasse la durée conseillée pour {platformInfo.label}. Pense à le\n"
            "              raccourcir.",
            "Ton script dépasse la durée maximale de {platformInfo.label} ({formatDuration(platformInfo.maxSeconds)}).\n"
            "              Raccourcis-le, sinon la plateforme refusera la vidéo.",
        ),
    ],
    "flow": [
        (
            'import ScriptStep from "./steps/ScriptStep";',
            'import ScriptStep from "./steps/ScriptStep";\nimport ScriptReview from "./steps/ScriptReview";',
        ),
        (
            '  const [notice, setNotice] = useState("");',
            '  const [notice, setNotice] = useState("");\n'
            '  const [review, setReview] = useState(false); // panneau d\'analyse du script ouvert\n'
            '  const [reviewedScript, setReviewedScript] = useState(""); // script déjà validé par l\'utilisateur',
        ),
        (
            "  function nextStage() {\n",
            "  function nextStage() {\n"
            "    // Étape Script : on analyse le texte avant de continuer (sauf s'il a déjà été validé)\n"
            '    if (stage === "script" && mode !== "none" && !problem("script") && script.trim() !== reviewedScript) {\n'
            "      if (!review) {\n"
            "        setReview(true); // 1er clic : on montre l'analyse\n"
            "        return;\n"
            "      }\n"
            "      setReviewedScript(script.trim()); // 2e clic : l'utilisateur continue avec son texte\n"
            "      setReview(false);\n"
            "    }\n",
        ),
        (
            "          rate={rate}\n        />\n      )}\n\n      {stage === \"voice\" && (",
            "          rate={rate}\n        />\n      )}\n\n"
            '      {stage === "script" && review && mode !== "none" && (\n'
            "        <ScriptReview\n"
            "          script={script}\n"
            "          platform={platform}\n"
            "          rate={rate}\n"
            "          onUse={(better) => setScript(better)}\n"
            "          onClose={() => setReview(false)}\n"
            "          onContinue={() => {\n"
            "            setReviewedScript(script.trim());\n"
            "            setReview(false);\n"
            '            goTo(STEPS[Math.min(stepIndex + 1, STEPS.length - 1)].stage);\n'
            "          }}\n"
            "        />\n"
            "      )}\n\n"
            '      {stage === "voice" && (',
        ),
    ],
    "server": [
        ("http\n  .createServer(", IMPROVE_FN + "http\n  .createServer("),
        (
            '      if (route === "POST /api/tts") {',
            '      if (route === "POST /api/improve-script") {\n'
            '        if (!currentUser(req)) return send(res, 401, { error: "Connecte-toi pour améliorer un script." });\n'
            '        if (tooMany(ip)) return send(res, 429, { error: "Trop de demandes. Réessaie dans une minute." });\n'
            "        return await improveScript(await readJson(req), res);\n"
            "      }\n\n"
            '      if (route === "POST /api/tts") {',
        ),
    ],
}
MARK = {"shared": "idealMin", "script": "idéal {platformInfo.idealMin}", "flow": "ScriptReview", "server": "improveScript"}

errors, out = [], {}
for name in NEEDED:
    if not os.path.exists(os.path.join(ROOT, "src/components/steps", name)):
        errors.append("Fichier manquant : src/components/steps/" + name)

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