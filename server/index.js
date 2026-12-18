import { handleProfile, handlePassword, handleLogoutOthers, handleServices, handlePrefs, handleVerify, handleResend, handleImage, serveImage, sendVerification } from "./account.js";
import { mailReady } from "./mail.js";
import { handleRemoveBg } from "./removeBg.js";
import { handleLocalTts } from "./localTts.js";
import { handleTts } from "./tts.js";
import { handleElevenVoices, handleElevenPreview, handleElevenClone } from "./elevenlabs.js";
import { handleStory } from "./story.js";
import { handleFight } from "./fight-server.js";
import { handleSubs } from "./subs-server.js";
import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PORT = 3001;
const KEY = process.env.ANTHROPIC_API_KEY;
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");

// Les comptes sont stockés dans server/data/users.json
const DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");
fs.mkdirSync(DATA_DIR, { recursive: true });

function readUsers() {
  let raw;
  try {
    raw = fs.readFileSync(USERS_FILE, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return []; // pas encore de compte
    throw error;
  }
  // Un fichier abîmé ne doit jamais être traité comme vide, sinon il serait écrasé
  let users;
  try {
    users = JSON.parse(raw);
  } catch {
    throw new Error("users.json est abîmé : fais-en une copie avant de le réparer.");
  }
  if (!Array.isArray(users)) throw new Error("users.json n'a pas le format attendu.");
  return users;
}
function writeUsers(users) {
  // Écriture dans un fichier temporaire, puis remplacement
  const tmp = `${USERS_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(users, null, 2));
  fs.renameSync(tmp, USERS_FILE);
}

// Mots de passe : jamais en clair, toujours hachés avec un sel
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}
function checkPassword(password, stored) {
  const [salt, hash] = stored.split(":");
  const test = crypto.scryptSync(password, salt, 64);
  return crypto.timingSafeEqual(test, Buffer.from(hash, "hex"));
}

// Session : cookie signé, valable 7 jours
function sign(value) {
  return crypto.createHmac("sha256", SECRET).update(value).digest("base64url");
}
function makeToken(userId) {
  const payload = Buffer.from(
    JSON.stringify({ id: userId, iat: Date.now(), exp: Date.now() + 7 * 86_400_000 })
  ).toString("base64url");
  return `${payload}.${sign(payload)}`;
}
function readToken(token) {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = sign(payload);
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    return data.exp > Date.now() ? { id: data.id, iat: Number(data.iat) || 0 } : null;
  } catch {
    return null;
  }
}
function getCookie(req, name) {
  const found = (req.headers.cookie || "")
    .split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${name}=`));
  return found ? found.slice(name.length + 1) : null;
}
function currentUser(req) {
  const token = readToken(getCookie(req, "session"));
  if (!token) return null;
  const user = readUsers().find((u) => u.id === token.id);
  // Les sessions ouvertes avant « Déconnecter mes autres appareils » ne marchent plus
  return user && token.iat >= (user.sessionsAfter || 0) ? user : null;
}
function setSession(res, userId) {
  res.setHeader(
    "Set-Cookie",
    `session=${makeToken(userId)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${7 * 86400}`
  );
}
function clearSession(res) {
  res.setHeader("Set-Cookie", "session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0");
}
// Propriétaire du site : l'email OWNER_EMAIL du fichier .env, sinon le tout premier compte créé
function isOwner(u) {
  const owner = (process.env.OWNER_EMAIL || "").trim().toLowerCase();
  if (owner) return u.email === owner;
  try { return readUsers()[0]?.id === u.id; } catch { return false; }
}
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, bio: u.bio || "", tiktok: u.tiktok || "", phone: u.phone || "", prefs: u.prefs || null, isOwner: isOwner(u),
  // Les comptes créés avant la vérification par email restent valides
  emailVerified: u.emailVerified !== false,
  avatar: u.avatar ? `/api/images/${u.avatar}` : "",
  banner: u.banner ? `/api/images/${u.banner}` : "",
  // Sans SMTP, le code s'affiche dans le terminal du serveur
  mailInTerminal: !mailReady() });

// Limite : 10 requêtes par minute et par IP
const hits = new Map();
function tooMany(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 10;
}

function send(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

class BadRequest extends Error {}

async function readJson(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 10_000) throw new BadRequest();
  }
  let data;
  try {
    data = body ? JSON.parse(body) : {};
  } catch {
    throw new BadRequest();
  }
  if (!data || typeof data !== "object") throw new BadRequest();
  return data;
}

async function generateScript(input, res) {
  if (!KEY || !KEY.startsWith("sk-ant-")) {
    return send(res, 500, { error: "Clé API manquante ou invalide dans .env." });
  }

  const idea = String(input.idea || "").trim().slice(0, 500);
  if (!idea) return send(res, 400, { error: "Décris d'abord ton idée." });

  const seconds = Math.min(Math.max(Number(input.seconds) || 45, 10), 90);
  const words = Math.round((seconds / 60) * 150);

  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": KEY,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: "claude-haiku-5-5",
        max_tokens: 700,
        system:
          "Tu écris des scripts de vidéos courtes en français. Accroche percutante, phrases courtes, appel à l'action. Réponds uniquement avec le texte à lire à voix haute, sans titre ni émojis.",
        messages: [
          {
            role: "user",
            content: `Idée : ${idea}\nPlateforme : ${String(input.platform || "TikTok").slice(0, 30)}\nTon : ${String(input.tone || "Dynamique").slice(0, 30)}\nLongueur : environ ${words} mots.`,
          },
        ],
      }),
    });
    const data = await r.json();
    if (!r.ok) {
      console.error("Erreur API :", r.status, data);
      return send(res, 502, { error: "L'API a refusé la demande (clé, crédits ou limite)." });
    }
    const script = (data.content || [])
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();
    return send(res, 200, { script });
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: "Impossible de joindre l'API." });
  }
}

// Améliore un script existant (étape Script → « Version améliorée »)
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

http
  .createServer(async (req, res) => {
    const route = `${req.method} ${req.url}`;
    const ip = req.socket.remoteAddress || "local";

    try {
      if (route === "GET /api/me") {
        const user = currentUser(req);
        return user ? send(res, 200, { user: publicUser(user) }) : send(res, 401, { error: "Non connecté." });
      }

      // Photos de profil et bannières
      if (req.method === "GET" && req.url.startsWith("/api/images/")) {
        if (serveImage(req.url.slice(12).split("?")[0], res)) return;
        return send(res, 404, { error: "Image introuvable." });
      }

      // Page « Mes paramètres »
      if (route.startsWith("POST /api/account/") || route === "GET /api/account/services") {
        const me = currentUser(req);
        if (!me) return send(res, 401, { error: "Connecte-toi." });
        const ctx = { readUsers, writeUsers, hashPassword, checkPassword, setSession, publicUser, send };
        if (route === "GET /api/account/services") {
          // Clés et crédits du serveur : seulement pour le propriétaire du site
          if (!isOwner(me)) return send(res, 403, { error: "Réservé au propriétaire du site." });
          return await handleServices(ctx, res);
        }
        if (tooMany(ip)) return send(res, 429, { error: "Trop d'essais. Réessaie dans une minute." });
        if (route === "POST /api/account/verify") return handleVerify(ctx, me, await readJson(req), res);
        if (route === "POST /api/account/verify/resend") return await handleResend(ctx, me, res);
        if (route === "POST /api/account/image/avatar") return await handleImage(ctx, me, "avatar", req, res);
        if (route === "POST /api/account/image/banner") return await handleImage(ctx, me, "banner", req, res);
        if (route === "POST /api/account/profile") return await handleProfile(ctx, me, await readJson(req), res);
        if (route === "POST /api/account/prefs") return handlePrefs(ctx, me, await readJson(req), res);
        if (route === "POST /api/account/password") return handlePassword(ctx, me, await readJson(req), res);
        if (route === "POST /api/account/logout-others") return handleLogoutOthers(ctx, me, res);
      }

      if (route === "POST /api/logout") {
        clearSession(res);
        return send(res, 200, { ok: true });
      }

      if (route === "POST /api/register") {
        if (tooMany(ip)) return send(res, 429, { error: "Trop d'essais. Réessaie dans une minute." });
        const input = await readJson(req);
        const name = String(input.name || "").trim().slice(0, 50);
        const email = String(input.email || "").trim().toLowerCase().slice(0, 120);
        const password = String(input.password || "");

        if (!name) return send(res, 400, { error: "Entre ton prénom ou pseudo." });
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return send(res, 400, { error: "Adresse email invalide." });
        if (password.length < 8 || password.length > 100)
          return send(res, 400, { error: "Le mot de passe doit faire au moins 8 caractères." });

        const users = readUsers();
        if (users.some((u) => u.email === email))
          return send(res, 409, { error: "Un compte existe déjà avec cet email." });

        const user = {
          id: crypto.randomUUID(),
          name,
          email,
          passwordHash: hashPassword(password),
          createdAt: Date.now(),
          emailVerified: false, // un code est envoyé par email juste après
        };
        users.push(user);
        writeUsers(users);
        setSession(res, user.id);
        const ctx = { readUsers, writeUsers, hashPassword, checkPassword, setSession, publicUser, send };
        const saved = await sendVerification(ctx, user);
        return send(res, 201, { user: publicUser(saved) });
      }

      if (route === "POST /api/login") {
        if (tooMany(ip)) return send(res, 429, { error: "Trop d'essais. Réessaie dans une minute." });
        const input = await readJson(req);
        const email = String(input.email || "").trim().toLowerCase();
        const password = String(input.password || "");

        const user = readUsers().find((u) => u.email === email);
        if (!user || !checkPassword(password, user.passwordHash))
          return send(res, 401, { error: "Email ou mot de passe incorrect." });

        setSession(res, user.id);
        return send(res, 200, { user: publicUser(user) });
      }

      if (route === "POST /api/generate-script") {
        if (!currentUser(req)) return send(res, 401, { error: "Connecte-toi pour générer un script." });
        if (tooMany(ip)) return send(res, 429, { error: "Trop de demandes. Réessaie dans une minute." });
        return await generateScript(await readJson(req), res);
      }

      if (route === "POST /api/improve-script") {
        if (!currentUser(req)) return send(res, 401, { error: "Connecte-toi pour améliorer un script." });
        if (tooMany(ip)) return send(res, 429, { error: "Trop de demandes. Réessaie dans une minute." });
        return await improveScript(await readJson(req), res);
      }

      if (route === "POST /api/tts") {
        if (!currentUser(req)) return send(res, 401, { error: "Connecte-toi pour utiliser les voix." });
        return await handleTts(req, res);
      }

      if (route.startsWith("GET /api/eleven/preview?")) {
        if (!currentUser(req)) return send(res, 401, { error: "Connecte-toi pour utiliser les voix." });
        return await handleElevenPreview(req, res);
      }

      if (route.startsWith("POST /api/eleven/clone?")) {
        if (!currentUser(req)) return send(res, 401, { error: "Connecte-toi pour cloner une voix." });
        return await handleElevenClone(req, res);
      }

      if (route === "POST /api/remove-bg") {
        if (!currentUser(req)) return send(res, 401, { error: "Connecte-toi pour détourer une image." });
        return await handleRemoveBg(req, res);
      }

      if (route === "GET /api/eleven/voices") {
        if (!currentUser(req)) return send(res, 401, { error: "Connecte-toi pour utiliser les voix." });
        return await handleElevenVoices(req, res);
      }

      if (route === "POST /api/voice") {
        if (!currentUser(req)) return send(res, 401, { error: "Connecte-toi pour utiliser les voix." });
        return await handleLocalTts(req, res);
      }

      if (route.startsWith("POST /api/fight/")) {
        const user = currentUser(req);
        if (!user) return send(res, 401, { error: "Connecte-toi pour exporter une vidéo." });
        return await handleFight(req, res, user);
      }

      if (req.url.startsWith("/api/subs/")) {
        const user = currentUser(req);
        if (!user) return send(res, 401, { error: "Connecte-toi pour créer des sous-titres." });
        return await handleSubs(req, res, user);
      }

      if (req.url.startsWith("/api/story/")) {
        const user = currentUser(req);
        if (!user) return send(res, 401, { error: "Connecte-toi pour créer une vidéo." });
        return await handleStory(req, res, user);
      }

      return send(res, 404, { error: "Route introuvable." });
    } catch (error) {
      if (res.headersSent) return res.end();
      if (error instanceof BadRequest) return send(res, 400, { error: "Requête invalide." });
      console.error(error);
      return send(res, 500, { error: "Erreur du serveur. Regarde le terminal." });
    }
  })
  // 127.0.0.1 : le serveur n'est accessible que depuis cet ordinateur
  .listen(PORT, "127.0.0.1", () => console.log(`Serveur prêt sur http://127.0.0.1:${PORT}`));
