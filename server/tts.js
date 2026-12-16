import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const KEY = process.env.OPENAI_API_KEY;
const MODEL = "gpt-4o-mini-tts";
const VOICES = [
  "alloy", "ash", "ballad", "coral", "echo", "fable", "onyx",
  "nova", "sage", "shimmer", "verse", "marin", "cedar",
];

// Les voix déjà générées sont gardées sur le disque : le même texte ne coûte rien la 2e fois
const CACHE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "data", "tts-cache");
fs.mkdirSync(CACHE_DIR, { recursive: true });

// Limite : 30 demandes par minute et par IP
const hits = new Map();
function tooMany(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 30;
}

function json(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 20_000) throw new Error("trop grand");
  }
  return body ? JSON.parse(body) : {};
}

function sendAudio(res, buffer, cache) {
  res.writeHead(200, {
    "Content-Type": "audio/mpeg",
    "Content-Length": buffer.length,
    "X-Cache": cache,
  });
  res.end(buffer);
}

export async function handleTts(req, res) {
  if (!KEY) {
    return json(res, 500, { error: "Clé OpenAI manquante : ajoute OPENAI_API_KEY dans le fichier .env." });
  }

  if (tooMany(req.socket.remoteAddress || "local")) {
    return json(res, 429, { error: "Trop de demandes. Réessaie dans une minute." });
  }

  let input;
  try {
    input = await readJson(req);
    if (!input || typeof input !== "object") throw new Error("format");
  } catch {
    return json(res, 400, { error: "Requête invalide." });
  }

  const text = String(input.input || "").trim();
  const voice = String(input.voice || "");
  const instructions = String(input.instructions || "").trim().slice(0, 500);
  const speed = Math.min(Math.max(Number(input.speed) || 1, 0.5), 2);

  if (!text) return json(res, 400, { error: "Il n'y a aucun texte à lire." });
  if (text.length > 4000) {
    return json(res, 400, { error: "Le texte est trop long (4000 caractères maximum)." });
  }
  if (!VOICES.includes(voice)) return json(res, 400, { error: "Voix inconnue." });

  const hash = crypto
    .createHash("sha256")
    .update(JSON.stringify([MODEL, voice, speed, instructions, text]))
    .digest("hex");
  const file = path.join(CACHE_DIR, `${hash}.mp3`);

  if (fs.existsSync(file)) {
    return sendAudio(res, fs.readFileSync(file), "hit");
  }

  try {
    const body = { model: MODEL, input: text, voice, response_format: "mp3", speed };
    if (instructions) body.instructions = instructions;

    const r = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!r.ok) {
      const detail = await r.text();
      console.error("Erreur OpenAI TTS :", r.status, detail);
      const messages = {
        401: "Clé OpenAI invalide. Vérifie le fichier .env.",
        429: "Limite OpenAI atteinte ou crédits insuffisants sur ton compte OpenAI.",
      };
      return json(res, 502, {
        error: messages[r.status] || "OpenAI n'a pas pu générer la voix.",
      });
    }

    const buffer = Buffer.from(await r.arrayBuffer());
    fs.writeFileSync(file, buffer);
    return sendAudio(res, buffer, "miss");
  } catch (e) {
    console.error(e);
    return json(res, 500, { error: "Impossible de joindre OpenAI." });
  }
}
