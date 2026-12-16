#!/usr/bin/env python3
# Cloneur de voix ElevenLabs : enregistre ou importe ta voix, elle apparaît dans « Mes voix ElevenLabs »
import os, sys

ROOT = os.path.expanduser("~/viral")
ELEVEN = os.path.join(ROOT, "server/elevenlabs.js")
INDEX = os.path.join(ROOT, "server/index.js")
STEP = os.path.join(ROOT, "src/components/steps/VoiceStep.tsx")
NEEDED = ["src/components/steps/VoiceCloner.tsx", "src/components/steps/voiceCloner.css"]


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


CLONE_CODE = r'''

// POST /api/eleven/clone?name=...&language=fr&gender=male&denoise=1
// Le corps de la requête est le fichier audio (enregistrement du micro ou fichier importé).
const MAX_SAMPLE = 25 * 1024 * 1024; // 25 Mo

function audioSeconds(file) {
  return new Promise((resolve) => {
    const child = spawn("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
    let out = "";
    child.stdout.on("data", (c) => (out += c));
    child.on("error", () => resolve(0));
    child.on("close", () => resolve(Number(out.trim()) || 0));
  });
}

export async function handleElevenClone(req, res) {
  if (!elevenEnabled()) return json(res, 400, { error: "Clé ElevenLabs manquante dans le fichier .env." });

  const params = new URL(req.url, "http://localhost").searchParams;
  const name = String(params.get("name") || "").trim().slice(0, 40);
  const language = /^[a-z]{2}$/.test(params.get("language") || "") ? params.get("language") : "fr";
  const gender = ["male", "female", "neutral"].includes(params.get("gender") || "") ? params.get("gender") : "";
  const denoise = params.get("denoise") === "1";
  if (name.length < 2) return json(res, 400, { error: "Donne un nom à ta voix (2 caractères minimum)." });

  // 1. On reçoit le fichier audio
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_SAMPLE) return json(res, 413, { error: "Fichier trop lourd (25 Mo maximum)." });
    chunks.push(chunk);
  }
  if (size < 1000) return json(res, 400, { error: "Aucun son reçu." });

  const id = crypto.randomUUID();
  const raw = path.join(CACHE_DIR, `clone-${id}.src`);
  const mp3 = path.join(CACHE_DIR, `clone-${id}.mp3`);
  fs.writeFileSync(raw, Buffer.concat(chunks));

  try {
    // 2. Conversion en MP3 propre (marche avec webm du micro, m4a, wav, et même une vidéo)
    try {
      await ffmpeg(["-i", raw, "-vn", "-ac", "1", "-ar", "44100", "-b:a", "192k", mp3]);
    } catch {
      return json(res, 400, { error: "Ce fichier n'est pas un son lisible. Essaie un MP3, un WAV ou un M4A." });
    }
    const seconds = await audioSeconds(mp3);
    if (seconds < 30) {
      return json(res, 400, { error: `Ton audio dure ${Math.round(seconds)} s : il faut au moins 30 secondes (idéal : 1 à 3 minutes).` });
    }

    // 3. Envoi à ElevenLabs (clonage instantané)
    const form = new FormData();
    form.append("name", name);
    form.append("description", "Voix clonée depuis Viral");
    form.append("remove_background_noise", denoise ? "true" : "false");
    form.append("labels", JSON.stringify({ language, ...(gender ? { gender } : {}) }));
    form.append("files", new Blob([fs.readFileSync(mp3)], { type: "audio/mpeg" }), "echantillon.mp3");

    const response = await fetch(`${BASE}/v1/voices/add`, { method: "POST", headers: { "xi-api-key": KEY }, body: form });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const detail = JSON.stringify(data?.detail || data || "").toLowerCase();
      console.error("Clonage refusé :", response.status, detail.slice(0, 300));
      if (detail.includes("voice_clon") || detail.includes("subscription") || detail.includes("upgrade") || response.status === 403)
        return json(res, 403, { error: "Ton abonnement ElevenLabs ne permet pas de cloner une voix par l'API (il faut au moins le plan Starter)." });
      if (detail.includes("limit") || detail.includes("maximum"))
        return json(res, 400, { error: "Tu as atteint le nombre maximum de voix de ton compte ElevenLabs. Supprimes-en une sur elevenlabs.io." });
      return json(res, response.status, { error: explain(response.status) });
    }

    voicesCache = { at: 0, list: [] }; // la liste des voix sera relue
    return json(res, 200, { id: data.voice_id, seconds: Math.round(seconds) });
  } finally {
    fs.rmSync(raw, { force: true });
    fs.rmSync(mp3, { force: true });
  }
}
'''

errors = []
eleven, index, step = read(ELEVEN), read(INDEX), read(STEP)
new_eleven, new_index, new_step = eleven, index, step

for name in NEEDED:
    if not os.path.exists(os.path.join(ROOT, name)):
        errors.append("Fichier manquant : " + name)

# 1. Serveur : fonction de clonage
if "handleElevenClone" in eleven:
    print("elevenlabs.js : Déjà installé")
else:
    if "let voicesCache" not in eleven:
        errors.append("elevenlabs.js : « let voicesCache » introuvable")
    new_eleven = eleven.rstrip() + CLONE_CODE

# 2. Serveur : route
if "handleElevenClone" in index:
    print("index.js : Déjà installé")
else:
    import_line = next((l for l in index.splitlines() if l.startswith("import {") and '"./elevenlabs.js"' in l), None)
    anchor = '      if (route === "GET /api/eleven/voices") {'
    if not import_line or index.count(anchor) != 1:
        errors.append("index.js : import ou route ElevenLabs introuvable")
    else:
        new_import = import_line.replace(" } from", ", handleElevenClone } from", 1)
        new_index = index.replace(import_line, new_import, 1)
        new_index = new_index.replace(
            anchor,
            '      if (route.startsWith("POST /api/eleven/clone?")) {\n'
            '        if (!currentUser(req)) return send(res, 401, { error: "Connecte-toi pour cloner une voix." });\n'
            "        return await handleElevenClone(req, res);\n"
            "      }\n\n" + anchor,
            1,
        )

# 3. Étape Voix : le cloneur au-dessus de la galerie + rechargement de la liste
if "VoiceCloner" in step:
    print("VoiceStep.tsx : Déjà installé")
else:
    reps = [
        (
            'import ElevenGallery, { type ElevenVoice } from "./ElevenGallery";',
            'import ElevenGallery, { type ElevenVoice } from "./ElevenGallery";\nimport VoiceCloner from "./VoiceCloner";',
        ),
        (
            '  const [elevenError, setElevenError] = useState("");',
            '  const [elevenError, setElevenError] = useState("");\n  const [reload, setReload] = useState(0); // +1 = relire la liste des voix',
        ),
        ('fetch("/api/eleven/voices")', 'fetch("/api/eleven/voices", { cache: "no-store" })'),
        (
            '      .catch(() => !cancelled && setElevenState("error"));\n    return () => {\n      cancelled = true;\n    };\n  }, []);',
            '      .catch(() => !cancelled && setElevenState("error"));\n    return () => {\n      cancelled = true;\n    };\n  }, [reload]);',
        ),
        (
            '      {elevenState === "on" && (\n        <ElevenGallery',
            '      {elevenState === "on" && (\n'
            "        <VoiceCloner\n"
            "          onCloned={(id) => {\n"
            "            setReload((n) => n + 1);\n"
            '            pickEleven("el:" + id);\n'
            "          }}\n"
            "        />\n"
            "      )}\n\n"
            '      {elevenState === "on" && (\n        <ElevenGallery',
        ),
    ]
    for old, new in reps:
        if new_step.count(old) != 1:
            errors.append("VoiceStep.tsx : texte introuvable → " + old.strip().splitlines()[0][:70])
        else:
            new_step = new_step.replace(old, new, 1)

if errors:
    print("ERREUR, rien n'a été modifié :")
    for e in errors:
        print("  -", e)
    sys.exit(1)

for p, old, new, label in [(ELEVEN, eleven, new_eleven, "elevenlabs.js"), (INDEX, index, new_index, "index.js"), (STEP, step, new_step, "VoiceStep.tsx")]:
    if new != old:
        with open(p, "w", encoding="utf-8") as f:
            f.write(new)
        print(label + " : OK")