// POST /api/remove-bg : enlève le fond d'une image (comme « Supprimer l'arrière-plan » dans CapCut).
// Utilise l'outil gratuit « rembg » installé dans ~/viral/.venv, avec le modèle isnet-general-use (licence Apache 2.0).
// La toute première fois, rembg télécharge son modèle (environ 180 Mo) : ça prend 1 à 2 minutes.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REMBG = process.env.REMBG_BIN || path.join(ROOT, ".venv", "bin", "rembg");
const MODEL = process.env.REMBG_MODEL || "isnet-general-use";
const MAX_IMAGE = 15 * 1024 * 1024;

const reply = (res, status, body) => {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
};

let running = 0;

export async function handleRemoveBg(req, res) {
  if (!fs.existsSync(REMBG)) {
    return reply(res, 501, { error: "L'outil de détourage n'est pas installé. Lance : cd ~/viral && python3 -m venv .venv && .venv/bin/pip install \"rembg[cpu,cli]\"" });
  }
  if (running >= 2) return reply(res, 429, { error: "Un détourage est déjà en cours, réessaie dans quelques secondes." });

  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_IMAGE) return reply(res, 413, { error: "Image trop lourde (15 Mo maximum)." });
    chunks.push(chunk);
  }
  if (size < 100) return reply(res, 400, { error: "Aucune image reçue." });

  const id = crypto.randomUUID();
  const input = path.join(os.tmpdir(), `viral-bg-${id}.img`);
  const output = path.join(os.tmpdir(), `viral-bg-${id}.png`);
  fs.writeFileSync(input, Buffer.concat(chunks));
  running++;
  try {
    await new Promise((resolve, reject) => {
      const child = spawn(REMBG, ["i", "-m", MODEL, input, output], { stdio: ["ignore", "ignore", "pipe"] });
      let err = "";
      child.stderr.on("data", (c) => (err += c));
      const timer = setTimeout(() => child.kill("SIGKILL"), 5 * 60_000);
      child.on("error", reject);
      child.on("close", (code) => {
        clearTimeout(timer);
        if (code === 0 && fs.existsSync(output)) resolve();
        else reject(new Error(err.slice(-400)));
      });
    });
    const png = fs.readFileSync(output);
    res.writeHead(200, { "Content-Type": "image/png", "Content-Length": png.length });
    return res.end(png);
  } catch (error) {
    console.error("Détourage :", error instanceof Error ? error.message : error);
    return reply(res, 500, { error: "Le détourage a échoué. Regarde le terminal du serveur pour le détail." });
  } finally {
    running--;
    fs.rmSync(input, { force: true });
    fs.rmSync(output, { force: true });
  }
}