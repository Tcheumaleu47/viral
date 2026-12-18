// Page « Mes paramètres » : profil, mot de passe, sessions et état des services
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import { sendMail, codeEmail } from "./mail.js";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ctx = outils du serveur : readUsers, writeUsers, hashPassword, checkPassword, setSession, publicUser, send
function update(ctx, id, change) {
  const users = ctx.readUsers();
  const i = users.findIndex((u) => u.id === id);
  if (i < 0) return null;
  users[i] = { ...users[i], ...change };
  ctx.writeUsers(users);
  return users[i];
}

// POST /api/account/profile { name, email, bio, tiktok, phone, password }
const PHONE = /^\+\d{1,4} \d[\d ]{5,16}$/;
export async function handleProfile(ctx, user, input, res) {
  const name = String(input.name ?? user.name).trim().slice(0, 50);
  const email = String(input.email ?? user.email).trim().toLowerCase().slice(0, 120);
  const bio = String(input.bio ?? user.bio ?? "").trim().slice(0, 160);
  const tk = String(input.tiktok ?? user.tiktok ?? "").trim().replace(/^@+/, "").replace(/[^\w.]/g, "").slice(0, 29);
  const tiktok = tk ? "@" + tk : "";
  const phone = String(input.phone ?? user.phone ?? "").trim().slice(0, 24);
  if (!name) return ctx.send(res, 400, { error: "Entre ton prénom ou pseudo." });
  if (!EMAIL.test(email)) return ctx.send(res, 400, { error: "Adresse email invalide." });
  if (phone && !PHONE.test(phone)) return ctx.send(res, 400, { error: "Numéro de téléphone invalide." });

  // Changer d'email ou de téléphone = changer un moyen de connexion : on redemande le mot de passe
  if (email !== user.email || phone !== (user.phone || "")) {
    if (!ctx.checkPassword(String(input.password || ""), user.passwordHash))
      return ctx.send(res, 401, { error: "Mot de passe incorrect : il faut le confirmer pour changer ton email ou ton téléphone." });
    if (email !== user.email && ctx.readUsers().some((u) => u.email === email && u.id !== user.id))
      return ctx.send(res, 409, { error: "Un autre compte utilise déjà cet email." });
  }
  const emailChanged = email !== user.email;
  let saved = update(ctx, user.id, { name, email, bio, tiktok, phone, ...(emailChanged ? { emailVerified: false } : {}) });
  // Nouvelle adresse : on envoie un code pour vérifier que c'est bien la tienne
  if (emailChanged) saved = (await sendVerification(ctx, saved)) || saved;
  return ctx.send(res, 200, { user: ctx.publicUser(saved) });
}

// POST /api/account/prefs { notifs: { [événement]: [email, tél, site] }, quiet: { on, from, to }, digest }
const EVENTS = ["export", "credits", "styles", "device", "tips"];
export function handlePrefs(ctx, user, input, res) {
  const notifs = {};
  for (const e of EVENTS) {
    const v = input?.notifs?.[e];
    notifs[e] = [0, 1, 2].map((i) => Boolean(Array.isArray(v) && v[i]));
  }
  const hour = (h, d) => (Number.isInteger(h) && h >= 0 && h < 24 ? h : d);
  const quiet = { on: Boolean(input?.quiet?.on), from: hour(input?.quiet?.from, 22), to: hour(input?.quiet?.to, 8) };
  const digest = ["semaine", "mois", "jamais"].includes(input?.digest) ? input.digest : "semaine";
  const saved = update(ctx, user.id, { prefs: { notifs, quiet, digest } });
  return ctx.send(res, 200, { user: ctx.publicUser(saved) });
}

// POST /api/account/password { current, next }
export function handlePassword(ctx, user, input, res) {
  const current = String(input.current || "");
  const next = String(input.next || "");
  if (!ctx.checkPassword(current, user.passwordHash)) return ctx.send(res, 401, { error: "Mot de passe actuel incorrect." });
  if (next.length < 8 || next.length > 100) return ctx.send(res, 400, { error: "Le nouveau mot de passe doit faire au moins 8 caractères." });
  if (next === current) return ctx.send(res, 400, { error: "Le nouveau mot de passe doit être différent de l'ancien." });
  // Nouveau mot de passe : les autres appareils sont déconnectés, celui-ci reste connecté
  update(ctx, user.id, { passwordHash: ctx.hashPassword(next), sessionsAfter: Date.now() });
  ctx.setSession(res, user.id);
  return ctx.send(res, 200, { ok: true });
}

// POST /api/account/logout-others : déconnecte tous les autres appareils
export function handleLogoutOthers(ctx, user, res) {
  update(ctx, user.id, { sessionsAfter: Date.now() });
  ctx.setSession(res, user.id);
  return ctx.send(res, 200, { ok: true });
}

// GET /api/account/services : ce qui est installé et configuré (jamais la valeur des clés)
const works = (cmd, args) => {
  try {
    return spawnSync(cmd, args, { stdio: "ignore", timeout: 5000 }).status === 0;
  } catch {
    return false;
  }
};

export async function handleServices(ctx, res) {
  const eleven = process.env.ELEVENLABS_API_KEY || "";
  const claude = (process.env.ANTHROPIC_API_KEY || "").startsWith("sk-ant-");
  const gemini = (process.env.GEMINI_API_KEY || "").length > 20;
  const rembg = fs.existsSync(process.env.REMBG_BIN || path.join(ROOT, ".venv", "bin", "rembg"));

  // Crédits ElevenLabs du mois (lecture seule, ne coûte rien)
  let credits = null;
  if (eleven) {
    try {
      const r = await fetch("https://api.elevenlabs.io/v1/user/subscription", { headers: { "xi-api-key": eleven } });
      if (r.ok) {
        const d = await r.json();
        credits = {
          used: Number(d.character_count) || 0,
          limit: Number(d.character_limit) || 0,
          reset: Number(d.next_character_count_reset_unix) || 0,
          plan: String(d.tier || ""),
        };
      } else credits = { error: r.status === 401 ? "Clé refusée par ElevenLabs." : `ElevenLabs a répondu ${r.status}.` };
    } catch {
      credits = { error: "ElevenLabs ne répond pas." };
    }
  }

  return ctx.send(res, 200, {
    services: [
      { id: "eleven", name: "ElevenLabs (voix)", ok: Boolean(eleven), hint: eleven ? "Clé trouvée dans .env" : "Ajoute ELEVENLABS_API_KEY dans .env" },
      {
        id: "ai",
        name: "IA des scripts",
        ok: claude || gemini,
        hint: claude ? "Claude (ANTHROPIC_API_KEY)" : gemini ? "Gemini (GEMINI_API_KEY, gratuit)" : "Ajoute GEMINI_API_KEY dans .env",
      },
      { id: "rembg", name: "Détourage (rembg)", ok: rembg, hint: rembg ? "Installé dans .venv" : "cd ~/viral && python3 -m venv .venv && .venv/bin/pip install \"rembg[cpu,cli]\"" },
      ...[works("ffmpeg", ["-version"])].map((ok) => ({ id: "ffmpeg", name: "ffmpeg (montage vidéo)", ok, hint: ok ? "Installé" : "sudo apt install -y ffmpeg" })),
      {
        id: "session",
        name: "Rester connecté après un redémarrage",
        ok: Boolean(process.env.SESSION_SECRET),
        hint: process.env.SESSION_SECRET
          ? "SESSION_SECRET présent dans .env"
          : 'echo "SESSION_SECRET=$(openssl rand -hex 32)" >> ~/viral/.env',
      },
    ],
    credits,
  });
}
/* ---------- Vérification de l'email : code à 6 chiffres envoyé par email ---------- */
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");

export async function sendVerification(ctx, user) {
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  const saved = update(ctx, user.id, { verify: { hash: sha(code), exp: Date.now() + 10 * 60_000, tries: 0, sentAt: Date.now() } });
  const mail = codeEmail(user.name, code);
  try {
    await sendMail(user.email, mail.subject, mail.text, mail.html);
  } catch (e) {
    console.error("Email non envoyé :", e.message);
  }
  return saved;
}

// POST /api/account/verify { code }
export function handleVerify(ctx, user, input, res) {
  if (user.emailVerified !== false) return ctx.send(res, 200, { user: ctx.publicUser(user) });
  const v = user.verify;
  if (!v || Date.now() > v.exp) return ctx.send(res, 410, { error: "Ce code a expiré. Demande un nouveau code." });
  if (v.tries >= 5) return ctx.send(res, 429, { error: "Trop d'essais. Demande un nouveau code." });
  const code = String(input.code || "").replace(/\D/g, "");
  if (code.length !== 6 || !crypto.timingSafeEqual(Buffer.from(sha(code)), Buffer.from(v.hash))) {
    update(ctx, user.id, { verify: { ...v, tries: v.tries + 1 } });
    return ctx.send(res, 400, { error: "Ce code ne correspond pas. Vérifie ton dernier email." });
  }
  const saved = update(ctx, user.id, { emailVerified: true, verify: null });
  return ctx.send(res, 200, { user: ctx.publicUser(saved) });
}

// POST /api/account/verify/resend : un nouveau code (une fois par minute)
export async function handleResend(ctx, user, res) {
  if (user.emailVerified !== false) return ctx.send(res, 200, { user: ctx.publicUser(user) });
  const wait = 60_000 - (Date.now() - (user.verify?.sentAt || 0));
  if (wait > 0) return ctx.send(res, 429, { error: `Attends encore ${Math.ceil(wait / 1000)} s avant de redemander un code.` });
  const saved = await sendVerification(ctx, user);
  return ctx.send(res, 200, { user: ctx.publicUser(saved) });
}

/* ---------- Photo de profil et bannière ---------- */
export const IMAGES_DIR = path.join(ROOT, "server", "data", "images");
const IMG_TYPES = { jpeg: "jpg", png: "png", webp: "webp" };

async function readBig(req, max) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > max) throw Object.assign(new Error("Image trop lourde."), { status: 413 });
    chunks.push(c);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString() || "{}");
  } catch {
    return {};
  }
}

// POST /api/account/image/avatar ou /banner  { data: "data:image/jpeg;base64,…" } ou { remove: true }
export async function handleImage(ctx, user, kind, req, res) {
  let input;
  try {
    input = await readBig(req, 2_500_000);
  } catch (e) {
    return ctx.send(res, e.status || 400, { error: e.message });
  }
  const old = user[kind];
  const drop = () => { if (old) fs.rm(path.join(IMAGES_DIR, path.basename(old)), { force: true }, () => {}); };
  if (input.remove) {
    drop();
    return ctx.send(res, 200, { user: ctx.publicUser(update(ctx, user.id, { [kind]: "" })) });
  }
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(input.data || ""));
  if (!m) return ctx.send(res, 400, { error: "Choisis une image JPG, PNG ou WebP." });
  const buf = Buffer.from(m[2], "base64");
  const ok = (m[1] === "jpeg" && buf[0] === 0xff && buf[1] === 0xd8) || (m[1] === "png" && buf.subarray(1, 4).toString() === "PNG") || (m[1] === "webp" && buf.subarray(8, 12).toString() === "WEBP");
  if (!ok || buf.length > 1_800_000) return ctx.send(res, 400, { error: "Cette image n'est pas valide." });
  fs.mkdirSync(IMAGES_DIR, { recursive: true });
  const file = `${crypto.randomUUID()}.${IMG_TYPES[m[1]]}`;
  fs.writeFileSync(path.join(IMAGES_DIR, file), buf);
  drop();
  return ctx.send(res, 200, { user: ctx.publicUser(update(ctx, user.id, { [kind]: file })) });
}

// GET /api/images/<fichier>
export function serveImage(name, res) {
  if (!/^[a-f0-9-]{36}\.(jpg|png|webp)$/.test(name)) return false;
  const file = path.join(IMAGES_DIR, name);
  if (!fs.existsSync(file)) return false;
  const type = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" }[name.split(".").pop()];
  res.writeHead(200, { "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" });
  fs.createReadStream(file).pipe(res);
  return true;
}
