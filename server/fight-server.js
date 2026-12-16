// Export du « Combat animé » en MP4 (H.264 + AAC), image par image, sans saccade.
//   POST /api/fight/start?fps=30    corps = le son du film (WAV)  → { job }
//   POST /api/fight/frame?job=…     corps = une image JPEG (dans l'ordre)
//   POST /api/fight/finish?job=…    → le fichier MP4
// Le navigateur calcule chaque image exactement au bon moment ; ffmpeg les assemble.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

const MAX_AUDIO = 60 * 1024 * 1024;
const MAX_FRAME = 4 * 1024 * 1024;
const MAX_FRAMES = 30 * 180; // 3 minutes à 30 images/s
const jobs = new Map();

function json(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function readBody(req, max) {
  return new Promise((resolve, reject) => {
    const parts = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > max) {
        req.destroy();
        reject(new Error("trop grand"));
      } else parts.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(parts)));
    req.on("error", reject);
  });
}

function cleanup(id) {
  const job = jobs.get(id);
  if (!job) return;
  jobs.delete(id);
  clearTimeout(job.timer);
  try { job.ff.kill("SIGKILL"); } catch { /* déjà fini */ }
  fs.rm(job.dir, { recursive: true, force: true }, () => {});
}

export async function handleFight(req, res, user) {
  const url = new URL(req.url, "http://local");
  const route = url.pathname;

  if (route === "/api/fight/start") {
    const mine = [...jobs.values()].filter((j) => j.user === user.id);
    mine.forEach((j) => cleanup(j.id)); // un seul export à la fois par compte
    const fps = Math.min(60, Math.max(15, Number(url.searchParams.get("fps")) || 30));
    const audio = await readBody(req, MAX_AUDIO);
    const id = crypto.randomUUID();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "combat-"));
    const wav = path.join(dir, "son.wav");
    const out = path.join(dir, "film.mp4");
    const hasAudio = audio.length > 44;
    if (hasAudio) fs.writeFileSync(wav, audio);
    const args = ["-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "mjpeg", "-i", "pipe:0"];
    if (hasAudio) args.push("-i", wav);
    args.push(
      "-vf", "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,format=yuv420p",
      "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-r", String(fps),
    );
    if (hasAudio) args.push("-c:a", "aac", "-b:a", "192k", "-shortest");
    args.push("-movflags", "+faststart", out);
    const ff = spawn("ffmpeg", args, { stdio: ["pipe", "ignore", "pipe"] });
    let err = "";
    ff.stderr.on("data", (c) => (err += c));
    const done = new Promise((resolve) => ff.on("close", (code) => resolve(code === 0 ? "" : err.slice(-400) || "ffmpeg a échoué")));
    ff.stdin.on("error", () => {});
    const job = { id, user: user.id, dir, out, ff, done, frames: 0, timer: null };
    job.timer = setTimeout(() => cleanup(id), 15 * 60_000);
    jobs.set(id, job);
    return json(res, 200, { job: id });
  }

  const job = jobs.get(url.searchParams.get("job") || "");
  if (!job || job.user !== user.id) return json(res, 404, { error: "Export introuvable (il a peut-être expiré). Relance l'export." });

  if (route === "/api/fight/frame") {
    const img = await readBody(req, MAX_FRAME);
    if (++job.frames > MAX_FRAMES) return json(res, 400, { error: "Vidéo trop longue (3 minutes maximum)." });
    if (!job.ff.stdin.write(img)) await new Promise((r) => job.ff.stdin.once("drain", r));
    return json(res, 200, { ok: true, frames: job.frames });
  }

  if (route === "/api/fight/finish") {
    job.ff.stdin.end();
    const error = await job.done;
    if (error || !fs.existsSync(job.out)) {
      console.error("Export du combat :", error);
      cleanup(job.id);
      return json(res, 500, { error: "La fabrication du MP4 a échoué." });
    }
    const stat = fs.statSync(job.out);
    res.writeHead(200, { "Content-Type": "video/mp4", "Content-Length": stat.size });
    await new Promise((resolve) => fs.createReadStream(job.out).on("close", resolve).pipe(res));
    cleanup(job.id);
    return;
  }

  return json(res, 404, { error: "Route introuvable." });
}