// Page « Mes paramètres » : profil, mot de passe, sessions et état des services
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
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
export function handleProfile(ctx, user, input, res) {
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
  const saved = update(ctx, user.id, { name, email, bio, tiktok, phone });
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