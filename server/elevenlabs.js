import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

// Voix ElevenLabs. La clé est lue dans le fichier .env (ELEVENLABS_API_KEY) : elle ne quitte jamais le serveur.
const KEY = process.env.ELEVENLABS_API_KEY || "";
const BASE = "https://api.elevenlabs.io";
const MODEL = process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2";

// Une voix déjà générée est gardée sur le disque : le même texte ne consomme pas tes crédits deux fois
const CACHE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "data", "eleven-cache");
fs.mkdirSync(CACHE_DIR, { recursive: true });

export const elevenEnabled = () => KEY.length > 0;
export const isElevenVoice = (id) => /^el:[A-Za-z0-9]{8,40}$/.test(String(id || ""));

function json(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

// Message clair selon la réponse d'ElevenLabs (sans jamais renvoyer la clé ni la réponse brute)
function explain(status) {
  if (status === 401) return "Clé ElevenLabs refusée : vérifie ELEVENLABS_API_KEY dans le fichier .env.";
  if (status === 402 || status === 429) return "Crédits ou limite ElevenLabs atteints. Réessaie plus tard ou utilise une voix gratuite.";
  if (status === 404) return "Cette voix ElevenLabs n'existe plus dans ton compte.";
  return "ElevenLabs a répondu avec une erreur (" + status + ").";
}

// Liste des voix de ton compte (gardée 10 minutes)
const LANG_NAMES = { french: "fr", english: "en", spanish: "es", german: "de", italian: "it", portuguese: "pt", arabic: "ar", dutch: "nl", polish: "pl", russian: "ru", turkish: "tr", japanese: "ja", korean: "ko", chinese: "zh", hindi: "hi", swedish: "sv" };
const ENGLISH_ACCENTS = ["american", "british", "australian", "irish", "canadian", "english", "us", "uk"];
const str = (x) => (typeof x === "string" ? x.trim() : "");

// Fiche d'une voix : langue (fr, en...), genre, âge, accent, usage, description
function voiceInfo(v) {
  const labels = v.labels && typeof v.labels === "object" ? v.labels : {};
  const verified = Array.isArray(v.verified_languages) ? v.verified_languages : [];
  const raw = [str(labels.language), str(v.fine_tuning?.language), str(verified[0]?.language)].find(Boolean) || "";
  let language = raw.toLowerCase();
  if (language.length > 3) language = LANG_NAMES[language] || "xx";
  language = language.slice(0, 2);
  const accent = str(labels.accent).toLowerCase();
  if (!language) language = ENGLISH_ACCENTS.some((a) => accent.includes(a)) ? "en" : accent.includes("french") || accent.includes("parisian") ? "fr" : "xx";
  return {
    gender: str(labels.gender).toLowerCase(),
    age: str(labels.age).toLowerCase(),
    accent,
    useCase: str(labels.use_case || labels["use case"]).toLowerCase(),
    description: str(labels.description || labels.descriptive).toLowerCase(),
    language,
  };
}

let voicesCache = { at: 0, list: [] };
export async function listElevenVoices() {
  if (!elevenEnabled()) return [];
  if (Date.now() - voicesCache.at < 10 * 60_000) return voicesCache.list;
  const response = await fetch(BASE + "/v1/voices", { headers: { "xi-api-key": KEY } });
  if (!response.ok) throw new Error(explain(response.status));
  const data = await response.json();
  const list = (Array.isArray(data?.voices) ? data.voices : [])
    .filter((v) => typeof v?.voice_id === "string" && typeof v?.name === "string")
    .map((v) => ({
      id: v.voice_id,
      name: v.name,
      category: typeof v.category === "string" ? v.category : "",
      labels: v.labels && typeof v.labels === "object" ? Object.values(v.labels).filter((x) => typeof x === "string").slice(0, 3) : [],
      preview: typeof v.preview_url === "string" && v.preview_url.startsWith("https://") ? v.preview_url : "",
      ...voiceInfo(v),
    }));
  voicesCache = { at: Date.now(), list };
  return list;
}
function ffmpeg(args) {
  return new Promise((resolve, reject) => {
    const child = spawn("ffmpeg", ["-loglevel", "error", "-y", ...args], { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    child.stderr.on("data", (c) => (err += c));
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(err.slice(-300)))));
  });
}

// Génère la phrase en MP3 (avec cache) et renvoie le chemin du fichier
export async function elevenSpeak(text, voiceId, speed = 1) {
  if (!elevenEnabled()) throw new Error("Clé ElevenLabs manquante : ajoute ELEVENLABS_API_KEY dans le fichier .env.");
  const id = String(voiceId).replace(/^el:/, "");
  const rate = Math.round(Math.min(Math.max(Number(speed) || 1, 0.5), 2) * 10) / 10;
  const hash = crypto.createHash("sha256").update(JSON.stringify([MODEL, id, rate, text])).digest("hex");
  const file = path.join(CACHE_DIR, hash + ".mp3");
  if (fs.existsSync(file)) return file;

  const url = BASE + "/v1/text-to-speech/" + encodeURIComponent(id) + "?output_format=mp3_44100_128";
  const response = await fetch(url, {
    method: "POST",
    headers: { "xi-api-key": KEY, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({ text, model_id: MODEL, voice_settings: { stability: 0.5, similarity_boost: 0.75 } }),
  });
  if (!response.ok) throw new Error(explain(response.status));
  const raw = Buffer.from(await response.arrayBuffer());

  // La vitesse est réglée par ffmpeg : elle marche pareil pour toutes les voix
  if (rate === 1) {
    fs.writeFileSync(file, raw);
  } else {
    const tmp = file + ".src.mp3";
    fs.writeFileSync(tmp, raw);
    try {
      await ffmpeg(["-i", tmp, "-af", "atempo=" + rate, "-b:a", "128k", file]);
    } finally {
      fs.rmSync(tmp, { force: true });
    }
  }
  return file;
}

// GET /api/eleven/voices : les voix de ton compte pour la galerie
export async function handleElevenVoices(req, res) {
  if (!elevenEnabled()) return json(res, 200, { enabled: false, voices: [] });
  try {
    return json(res, 200, { enabled: true, voices: await listElevenVoices() });
  } catch (error) {
    return json(res, 502, { enabled: true, voices: [], error: error instanceof Error ? error.message : "ElevenLabs ne répond pas." });
  }
}

// GET /api/eleven/preview?id=XXX : l'extrait d'une voix, téléchargé par le serveur puis gardé sur le disque.
// 1) l'extrait officiel d'ElevenLabs (gratuit) ; 2) s'il n'existe pas ou ne marche pas :
//    une phrase courte générée une seule fois (environ 40 crédits), puis gardée pour toujours.
const SAMPLE_TEXT = "Salut ! Voici ma voix pour tes vidéos.";

export async function handleElevenPreview(req, res) {
  const id = new URL(req.url, "http://localhost").searchParams.get("id") || "";
  if (!/^[A-Za-z0-9]{8,40}$/.test(id)) return json(res, 400, { error: "Voix inconnue." });
  if (!elevenEnabled()) return json(res, 400, { error: "Clé ElevenLabs manquante." });

  const file = path.join(CACHE_DIR, `preview-${id}.mp3`);
  try {
    if (!fs.existsSync(file)) {
      const voice = (await listElevenVoices()).find((v) => v.id === id);
      let ok = false;

      if (voice?.preview) {
        try {
          const url = new URL(voice.preview);
          const headers = url.hostname === "api.elevenlabs.io" ? { "xi-api-key": KEY } : {};
          const response = await fetch(url, { headers });
          if (response.ok) {
            const tmp = `${file}.src`;
            fs.writeFileSync(tmp, Buffer.from(await response.arrayBuffer()));
            try {
              // Converti en MP3 : le navigateur peut toujours le lire
              await ffmpeg(["-i", tmp, "-vn", "-ac", "2", "-ar", "44100", "-b:a", "128k", file]);
              ok = true;
            } finally {
              fs.rmSync(tmp, { force: true });
            }
          }
        } catch {
          ok = false;
        }
      }

      if (!ok) {
        fs.rmSync(file, { force: true });
        fs.copyFileSync(await elevenSpeak(SAMPLE_TEXT, "el:" + id, 1), file);
        console.log(`Extrait généré pour la voix ${id} (${SAMPLE_TEXT.length} crédits, une seule fois)`);
      }
    }

    const data = fs.readFileSync(file);
    res.writeHead(200, { "Content-Type": "audio/mpeg", "Content-Length": data.length, "Cache-Control": "private, max-age=86400" });
    return res.end(data);
  } catch (error) {
    return json(res, 502, { error: error instanceof Error ? error.message : "Extrait indisponible." });
  }
}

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
