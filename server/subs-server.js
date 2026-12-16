// Sous-titres IA : la vidéo est envoyée une fois, transcrite mot par mot (ElevenLabs),
// puis les sous-titres stylés sont incrustés par ffmpeg.
//   POST /api/subs/upload            corps = la vidéo              → { job, duration, width, height }
//   POST /api/subs/transcribe?job=…  (&lang=fr)                    → { language, words: [{ text, start, end }] }
//   POST /api/subs/render?job=…      corps = le fichier .ass      → { ok } (la fabrication tourne en fond)
//   GET  /api/subs/status?job=…                                    → { state, progress, error }
//   GET  /api/subs/result?job=…                                    → la vidéo MP4 sous-titrée
// La clé ElevenLabs est lue dans .env et ne quitte jamais le serveur.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const KEY = process.env.ELEVENLABS_API_KEY || "";
const FONTS = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "fonts");
const MAX_VIDEO = 500 * 1024 * 1024; // 500 Mo
const MAX_SECONDS = 10 * 60; // 10 minutes
const jobs = new Map();

function json(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function run(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, { ...opts, stdio: ["ignore", "pipe", "pipe"] });
    let out = "", err = "";
    p.stdout.on("data", (c) => (out += c));
    p.stderr.on("data", (c) => (err += c));
    p.on("error", (e) => resolve({ code: -1, out, err: String(e) }));
    p.on("close", (code) => resolve({ code, out, err }));
  });
}

// Écrit le corps de la requête dans un fichier, sans dépasser la taille maximale
function saveBody(req, file, max) {
  return new Promise((resolve, reject) => {
    const ws = fs.createWriteStream(file);
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > max) {
        req.destroy();
        ws.destroy();
        reject(new Error("trop grand"));
      }
    });
    req.pipe(ws);
    ws.on("finish", () => resolve(size));
    ws.on("error", reject);
    req.on("error", reject);
  });
}

function readText(req, max) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.setEncoding("utf8");
    req.on("data", (c) => {
      body += c;
      if (body.length > max) {
        req.destroy();
        reject(new Error("trop grand"));
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

async function probe(file) {
  const r = await run("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,width,height:format=duration", "-of", "json", file]);
  if (r.code !== 0) return null;
  try {
    const d = JSON.parse(r.out);
    const v = (d.streams || []).find((s) => s.codec_type === "video");
    const a = (d.streams || []).some((s) => s.codec_type === "audio");
    const duration = Number(d.format?.duration) || 0;
    if (!v || !duration) return null;
    return { width: v.width, height: v.height, duration, hasAudio: a };
  } catch {
    return null;
  }
}

function cleanup(id) {
  const job = jobs.get(id);
  if (!job) return;
  jobs.delete(id);
  clearTimeout(job.timer);
  try { job.ff?.kill("SIGKILL"); } catch { /* déjà fini */ }
  fs.rm(job.dir, { recursive: true, force: true }, () => {});
}

// Échappement d'un chemin dans un filtre ffmpeg
const filterPath = (p) => p.replace(/[\\':,\[\]]/g, "\\$&");

async function transcribe(audioFile, lang) {
  const send = async (model) => {
    const form = new FormData();
    form.append("file", new Blob([fs.readFileSync(audioFile)], { type: "audio/mpeg" }), "audio.mp3");
    form.append("model_id", model);
    form.append("timestamps_granularity", "word");
    form.append("tag_audio_events", "false");
    if (lang) form.append("language_code", lang);
    return fetch("https://api.elevenlabs.io/v1/speech-to-text", { method: "POST", headers: { "xi-api-key": KEY }, body: form });
  };
  let r = await send("scribe_v2");
  if (r.status === 400 || r.status === 422) r = await send("scribe_v1"); // ancien modèle si le nouveau est refusé
  return r;
}

export async function handleSubs(req, res, user) {
  const url = new URL(req.url, "http://local");
  const route = url.pathname;

  if (route === "/api/subs/upload" && req.method === "POST") {
    for (const j of [...jobs.values()]) if (j.user === user.id) cleanup(j.id); // une vidéo à la fois par compte
    const id = crypto.randomUUID();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "soustitres-"));
    const input = path.join(dir, "video");
    try {
      await saveBody(req, input, MAX_VIDEO);
    } catch {
      fs.rm(dir, { recursive: true, force: true }, () => {});
      return json(res, 413, { error: "Vidéo trop lourde (500 Mo maximum)." });
    }
    const info = await probe(input);
    if (!info) {
      fs.rm(dir, { recursive: true, force: true }, () => {});
      return json(res, 400, { error: "Ce fichier n'est pas une vidéo lisible." });
    }
    if (info.duration > MAX_SECONDS) {
      fs.rm(dir, { recursive: true, force: true }, () => {});
      return json(res, 400, { error: "Vidéo trop longue (10 minutes maximum)." });
    }
    const job = { id, user: user.id, dir, input, ...info, state: "idle", progress: 0, error: "", ff: null, timer: null };
    job.timer = setTimeout(() => cleanup(id), 60 * 60_000);
    jobs.set(id, job);
    return json(res, 200, { job: id, duration: info.duration, width: info.width, height: info.height, hasAudio: info.hasAudio });
  }

  const job = jobs.get(url.searchParams.get("job") || "");
  if (!job || job.user !== user.id) return json(res, 404, { error: "Vidéo introuvable sur le serveur (elle a peut-être expiré). Renvoie-la." });

  if (route === "/api/subs/transcribe" && req.method === "POST") {
    if (!KEY) return json(res, 400, { error: "Ajoute ELEVENLABS_API_KEY dans le fichier .env pour transcrire la voix." });
    if (!job.hasAudio) return json(res, 400, { error: "Cette vidéo n'a pas de son : rien à transcrire." });
    const lang = (url.searchParams.get("lang") || "").replace(/[^a-z]/gi, "").slice(0, 3);
    const audio = path.join(job.dir, "audio.mp3");
    const ex = await run("ffmpeg", ["-y", "-v", "error", "-i", job.input, "-vn", "-ac", "1", "-ar", "16000", "-b:a", "64k", audio]);
    if (ex.code !== 0) return json(res, 500, { error: "Le son de la vidéo n'a pas pu être extrait." });
    try {
      const r = await transcribe(audio, lang);
      if (!r.ok) {
        console.error("Transcription ElevenLabs :", r.status, (await r.text()).slice(0, 300));
        return json(res, 502, { error: r.status === 401 ? "Clé ElevenLabs refusée : vérifie ELEVENLABS_API_KEY." : `La transcription a échoué (erreur ${r.status}).` });
      }
      const data = await r.json();
      const words = (data.words || [])
        .filter((w) => !w.type || w.type === "word")
        .map((w) => ({ text: String(w.text || "").trim(), start: Number(w.start) || 0, end: Number(w.end) || 0 }))
        .filter((w) => w.text);
      return json(res, 200, { language: data.language_code || lang, words });
    } catch (e) {
      console.error("Transcription :", e);
      return json(res, 502, { error: "Impossible de joindre ElevenLabs." });
    }
  }

  if (route === "/api/subs/render" && req.method === "POST") {
    if (job.state === "running") return json(res, 409, { error: "Une fabrication est déjà en cours." });
    let ass;
    try {
      ass = await readText(req, 5 * 1024 * 1024);
    } catch {
      return json(res, 413, { error: "Sous-titres trop longs." });
    }
    if (!ass.includes("[Events]")) return json(res, 400, { error: "Sous-titres invalides." });
    fs.writeFileSync(path.join(job.dir, "subs.ass"), ass);
    const out = path.join(job.dir, "sous-titres.mp4");
    const subs = `ass=filename=subs.ass:fontsdir=${filterPath(FONTS)}`;
    const vertical = url.searchParams.get("frame") === "vertical";
    const args = ["-y", "-v", "error", "-i", job.input];
    if (vertical) {
      // format TikTok 9:16 : la vidéo au centre, le fond = la même vidéo agrandie et floutée
      args.push(
        "-filter_complex",
        `[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=24:3,eq=brightness=-0.08[bg];[0:v]scale=1080:1920:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,${subs}[v]`,
        "-map", "[v]", "-map", "0:a?",
      );
    } else {
      args.push("-vf", `scale=trunc(iw/2)*2:trunc(ih/2)*2,${subs}`);
    }
    args.push("-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", "-progress", "pipe:1", "-nostats", out);
    job.state = "running";
    job.progress = 0;
    job.error = "";
    const ff = spawn("ffmpeg", args, { cwd: job.dir, stdio: ["ignore", "pipe", "pipe"] });
    job.ff = ff;
    let err = "";
    ff.stdout.on("data", (c) => {
      const m = /out_time_ms=(\d+)/.exec(String(c));
      if (m) job.progress = Math.min(0.99, Number(m[1]) / 1e6 / job.duration);
    });
    ff.stderr.on("data", (c) => (err += c));
    ff.on("close", (code) => {
      job.ff = null;
      if (code === 0 && fs.existsSync(out)) {
        job.state = "done";
        job.progress = 1;
      } else {
        job.state = "error";
        job.error = "La fabrication de la vidéo a échoué.";
        console.error("Sous-titres ffmpeg :", err.slice(-600));
      }
    });
    return json(res, 200, { ok: true });
  }

  if (route === "/api/subs/status") {
    return json(res, 200, { state: job.state, progress: job.progress, error: job.error });
  }

  if (route === "/api/subs/result") {
    const out = path.join(job.dir, "sous-titres.mp4");
    if (job.state !== "done" || !fs.existsSync(out)) return json(res, 404, { error: "La vidéo n'est pas encore prête." });
    const stat = fs.statSync(out);
    res.writeHead(200, { "Content-Type": "video/mp4", "Content-Length": stat.size });
    await new Promise((resolve) => fs.createReadStream(out).on("close", resolve).pipe(res));
    return;
  }

  return json(res, 404, { error: "Route introuvable." });
}