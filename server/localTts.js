import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { elevenSpeak, isElevenVoice } from "./elevenlabs.js";

// Voix gratuites générées sur ton ordinateur avec Piper + ffmpeg (aucune clé, aucun compte)
const SERVER_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SERVER_DIR, "..");
const PIPER = process.env.PIPER_BIN || path.join(ROOT, ".venv-tts", "bin", "piper");
const VOICES_DIR = path.join(SERVER_DIR, "data", "piper");
const CACHE_DIR = path.join(SERVER_DIR, "data", "voice-cache");
fs.mkdirSync(CACHE_DIR, { recursive: true });

// Réglage de la voix « Morphée » : plus grave, plus lente, un peu d'écho
const MORPHEE = "asetrate=44100*0.9,aresample=44100,volume=0.85,bass=g=3,aecho=0.8:0.6:45:0.2";

export const VOICES = {
  morphee: { model: "fr_FR-tom-medium", filter: MORPHEE },
  tom: { model: "fr_FR-tom-medium", filter: "" },
  siwis: { model: "fr_FR-siwis-medium", filter: "" },
  upmc: { model: "fr_FR-upmc-medium", filter: "" },
  mls: { model: "fr_FR-mls-medium", filter: "" },
  gilles: { model: "fr_FR-gilles-low", filter: "" },
};

// Limite : 30 demandes par minute et par IP
const hits = new Map();
function tooMany(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 30;
}

// Une seule génération à la fois, pour ne pas surcharger l'ordinateur
let queue = Promise.resolve();
function enqueue(task) {
  const result = queue.then(task, task);
  queue = result.catch(() => {});
  return result;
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

function run(command, args, input) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["pipe", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("error", (error) => reject(error));
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} a échoué (code ${code}) : ${stderr.slice(-300)}`));
    });
    child.stdin.on("error", () => {});
    child.stdin.end(input || "");
  });
}

function sendAudio(res, file, cache) {
  const buffer = fs.readFileSync(file);
  res.writeHead(200, {
    "Content-Type": "audio/mpeg",
    "Content-Length": buffer.length,
    "X-Cache": cache,
  });
  res.end(buffer);
}

// Utilisé par l'export vidéo : écrit la narration d'une phrase dans un fichier MP3
export async function synthesizeVoice(text, voiceId, speed, target) {
  if (isElevenVoice(voiceId)) {
    fs.copyFileSync(await elevenSpeak(text, voiceId, speed), target);
    return;
  }
  const voice = VOICES[voiceId];
  const wav = `${target}.wav`;
  try {
    await enqueue(async () => {
      await run(PIPER, ["--model", voice.model, "--data-dir", VOICES_DIR, "--output_file", wav], text);
      const chain = ["aresample=44100", voice.filter, speed !== 1 ? `atempo=${speed}` : ""].filter(Boolean).join(",");
      await run("ffmpeg", ["-loglevel", "error", "-y", "-i", wav, "-af", chain, "-ac", "1", "-b:a", "96k", "-f", "mp3", target]);
    });
  } finally {
    fs.rmSync(wav, { force: true });
  }
}

export async function handleLocalTts(req, res) {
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
  const voiceId = String(input.voice || "");
  const speed = Math.round(Math.min(Math.max(Number(input.speed) || 1, 0.5), 2) * 10) / 10;
  const voice = VOICES[voiceId];

  if (!text) return json(res, 400, { error: "Il n'y a aucun texte à lire." });
  if (text.length > 4000) {
    return json(res, 400, { error: "Le texte est trop long (4000 caractères maximum)." });
  }
  if (isElevenVoice(voiceId)) {
    try {
      return sendAudio(res, await elevenSpeak(text, voiceId, speed), "eleven");
    } catch (error) {
      return json(res, 502, { error: error instanceof Error ? error.message : "ElevenLabs ne répond pas." });
    }
  }
  if (!voice) return json(res, 400, { error: "Voix inconnue." });

  if (!fs.existsSync(path.join(VOICES_DIR, `${voice.model}.onnx`))) {
    return json(res, 500, {
      error: `La voix ${voice.model} n'est pas téléchargée. Lance la commande de téléchargement des voix.`,
    });
  }

  const hash = crypto
    .createHash("sha256")
    .update(JSON.stringify([voiceId, voice.model, voice.filter, speed, text]))
    .digest("hex");
  const cached = path.join(CACHE_DIR, `${hash}.mp3`);

  if (fs.existsSync(cached)) return sendAudio(res, cached, "hit");

  const tmpWav = path.join(os.tmpdir(), `viral-${hash}.wav`);
  const tmpMp3 = path.join(CACHE_DIR, `${hash}.tmp.mp3`);

  try {
    await enqueue(async () => {
      await run(PIPER, ["--model", voice.model, "--data-dir", VOICES_DIR, "--output_file", tmpWav], text);

      const chain = ["aresample=44100", voice.filter, speed !== 1 ? `atempo=${speed}` : ""]
        .filter(Boolean)
        .join(",");

      await run("ffmpeg", [
        "-loglevel", "error", "-y", "-i", tmpWav, "-af", chain, "-ac", "1", "-b:a", "96k", "-f", "mp3", tmpMp3,
      ]);
      fs.renameSync(tmpMp3, cached);
    });

    return sendAudio(res, cached, "miss");
  } catch (error) {
    console.error("Erreur voix locale :", error.message);
    const missing = error.code === "ENOENT";
    return json(res, 500, {
      error: missing
        ? "Piper ou ffmpeg est introuvable. Vérifie l'installation (dossier .venv-tts et ffmpeg)."
        : "La voix n'a pas pu être générée. Regarde le terminal du serveur.",
    });
  } finally {
    fs.rmSync(tmpWav, { force: true });
    fs.rmSync(tmpMp3, { force: true });
  }
}
