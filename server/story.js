// Modèle « Récit historique » : envoi des fichiers, voix, sous-titres et export MP4 avec ffmpeg
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { synthesizeVoice, VOICES } from "./localTts.js";
import { isElevenVoice } from "./elevenlabs.js";
import { musicBeats, snapToBeats } from "./beats.js";

const SERVER_DIR = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS = path.join(SERVER_DIR, "data", "uploads");
const RENDERS = path.join(SERVER_DIR, "data", "renders");
// Dépose ici les musiques proposées par le site (seulement des sons que tu as le droit de diffuser)
const LIBRARY = path.join(SERVER_DIR, "assets", "music");
for (const dir of [UPLOADS, RENDERS, LIBRARY]) fs.mkdirSync(dir, { recursive: true });

const FPS = 30;
const MAX_SECONDS = 600;
const RATE = 44100;
const MB = 1024 * 1024;
const LIMITS = { image: 15 * MB, audio: 60 * MB, perUser: 500 * MB };
const UUID = /^[0-9a-f-]{36}$/;
const AUDIO_EXT = /\.(mp3|wav|ogg|m4a)$/i;

class UserError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function json(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

async function readBody(req, max) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= max) chunks.push(chunk); // on lit jusqu'au bout pour pouvoir répondre
  }
  if (size > max) throw new UserError("Fichier ou demande trop volumineux.", 413);
  return Buffer.concat(chunks);
}

// Le type est reconnu à partir du contenu, jamais à partir du nom envoyé
function detect(b) {
  const ascii = (from, to) => b.subarray(from, to).toString("latin1");
  if (ascii(0, 8) === "\x89PNG\r\n\x1a\n") return { kind: "image", ext: "png" };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { kind: "image", ext: "jpg" };
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return { kind: "image", ext: "webp" };
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WAVE") return { kind: "audio", ext: "wav" };
  if (ascii(0, 4) === "OggS") return { kind: "audio", ext: "ogg" };
  if (ascii(4, 8) === "ftyp") return { kind: "audio", ext: "m4a" };
  if (ascii(0, 3) === "ID3" || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return { kind: "audio", ext: "mp3" };
  return null;
}

// On impose le lecteur ffmpeg : un fichier envoyé ne peut pas en charger un autre
const DEMUXER = { png: "png_pipe", jpg: "jpeg_pipe", webp: "webp_pipe", wav: "wav", ogg: "ogg", m4a: "mov", mp3: "mp3" };
const safeInput = (file) => ["-protocol_whitelist", "file,pipe", "-f", DEMUXER[path.extname(file).slice(1).toLowerCase()], "-i", file];

function run(command, args, { cwd, onLine } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      if (onLine) String(chunk).split("\n").forEach(onLine);
      else stdout += chunk;
    });
    child.stderr.on("data", (chunk) => (stderr = (stderr + chunk).slice(-2000)));
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0 ? resolve(stdout) : reject(new Error(`${command} (code ${code}) : ${stderr.slice(-800)}`))
    );
  });
}
const ffmpeg = (args, options) => run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-nostdin", "-y", ...args], options);

function userDir(userId) {
  if (!UUID.test(userId)) throw new UserError("Compte invalide.");
  const dir = path.join(UPLOADS, userId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

// Les fichiers de plus de 24 h sont supprimés
function cleanOld(dir) {
  for (const name of fs.readdirSync(dir)) {
    const file = path.join(dir, name);
    if (Date.now() - fs.statSync(file).mtimeMs > 86_400_000) fs.rmSync(file, { recursive: true, force: true });
  }
}

async function upload(req, res, userId) {
  const dir = userDir(userId);
  cleanOld(dir);
  const buffer = await readBody(req, LIMITS.audio);
  const type = detect(buffer);
  if (!type) throw new UserError("Format refusé. Images : PNG, JPG, WEBP. Sons : MP3, WAV, OGG, M4A.");
  if (buffer.length > LIMITS[type.kind]) throw new UserError("Image trop lourde (15 Mo maximum).", 413);
  const used = fs.readdirSync(dir).reduce((sum, n) => sum + fs.statSync(path.join(dir, n)).size, 0);
  if (used + buffer.length > LIMITS.perUser) throw new UserError("Espace d'envoi plein. Réessaie plus tard.", 413);

  const id = crypto.randomUUID();
  const file = path.join(dir, `${id}.${type.ext}`);
  fs.writeFileSync(file, buffer);

  if (type.kind === "image") {
    let size = "";
    try {
      size = await run("ffprobe", ["-v", "error", ...safeInput(file).slice(0, -2), "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", file]);
    } catch {
      /* image illisible */
    }
    const [w, h] = size.trim().split(",").map(Number);
    if (!w || !h || w * h > 40_000_000) {
      fs.rmSync(file, { force: true });
      throw new UserError("Image illisible ou trop grande (40 mégapixels maximum).");
    }
  }
  return json(res, 201, { id, kind: type.kind });
}

function findUpload(userId, id, kind) {
  if (!UUID.test(String(id))) throw new UserError("Fichier invalide.");
  const dir = userDir(userId);
  const name = fs.readdirSync(dir).find((n) => n.startsWith(`${id}.`));
  const isImage = name && /\.(png|jpg|webp)$/.test(name);
  if (!name || (kind === "image") !== Boolean(isImage)) throw new UserError("Un fichier envoyé est introuvable. Relance la création.");
  return path.join(dir, name);
}

const listMusic = () => fs.readdirSync(LIBRARY).filter((n) => AUDIO_EXT.test(n)).sort();

function num(value, min, max, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : fallback;
}
const pick = (value, list) => (list.includes(value) ? value : list[0]);

// Vérifie tous les réglages reçus
function readSettings(input, userId) {
  if (!input || typeof input !== "object") throw new UserError("Réglages invalides.");
  const ids = Array.isArray(input.images) ? input.images : [];
  if (ids.length < 1 || ids.length > 20) throw new UserError("Choisis entre 1 et 20 images.");
  const optional = (id, kind) => (id ? findUpload(userId, id, kind) : null);

  let music = null;
  if (input.libraryMusic) {
    if (!listMusic().includes(input.libraryMusic)) throw new UserError("Musique du site introuvable.");
    music = path.join(LIBRARY, input.libraryMusic);
  } else if (input.music) music = findUpload(userId, input.music, "audio");

  const o = input.overlay || {};
  return {
    title: String(input.title || "").trim().slice(0, 80),
    script: markHooks(
      markWords(String(input.script || "").trim().slice(0, 12_000), input.subtitleAnim ? input.wordMarks : null),
      input.subtitleAnim ? input.subtitleHooks : null,
    ),
    hooks: input.subtitleAnim ? readHooks(input.subtitleHooks, userId) : [],
    introHook: input.subtitleAnim ? readIntroHook(input.introHook, String(input.script || "")) : null,
    voice: input.voice && (Object.hasOwn(VOICES, input.voice) || isElevenVoice(input.voice)) ? input.voice : null,
    speed: num(input.speed, 0.5, 2, 1),
    duration: num(input.duration, 5, MAX_SECONDS, 45),
    images: ids.map((id) => findUpload(userId, id, "image")),
    intro: optional(input.intro, "image"),
    introSeconds: num(input.introSeconds, 0, 15, 5),
    imageSeconds: num(input.imageSeconds, 0.3, 20, 0.7),
    voiceAfterIntro: Boolean(input.voiceAfterIntro),
    format: pick(input.format, ["band", "vertical", "wide"]),
    fit: pick(input.fit, ["cover", "contain"]),
    look: {
      brightness: num(input.look?.brightness, -0.4, 0.2, -0.08),
      contrast: num(input.look?.contrast, 0.6, 2, 1.3),
      saturation: num(input.look?.saturation, 0, 1.5, 0.55),
      sepia: Boolean(input.look?.sepia),
      vignette: Boolean(input.look?.vignette),
    },
    overlay: o.id
      ? {
          file: findUpload(userId, o.id, "image"),
          start: num(o.start, 0, MAX_SECONDS, 11),
          fade: num(o.fade, 0, 15, 1.5),
          height: num(o.height, 20, 100, 85),
          x: pick(o.x, ["left", "center", "right"]),
          y: pick(o.y, ["bottom", "center", "top"]),
        }
      : null,
    subtitles: Boolean(input.subtitles),
    // Seul Texte → Vidéo envoie subtitleAnim : Récit en images garde ses sous-titres d'origine
    subtitleStyle: input.subtitleAnim ? pick(input.subtitleStyle, ["classic", "capcut", "karaoke", "word"]) : "classic",
    subtitleFont: pick(input.subtitleFont, ["DejaVu Sans", "Liberation Sans", "Liberation Sans Narrow", "Noto Sans Display", "DejaVu Serif", "C059"]),
    subtitleColor: pick(input.subtitleColor, ["#ffffff", "#ffd400", "#35d6b0", "#ff5c8a", "#7c6cff", "#ff7a3d", "#4dabff", "#000000"]),
    highlightColor: pick(input.highlightColor, ["#ffd400", ...["#ffffff", "#ffd400", "#35d6b0", "#ff5c8a", "#7c6cff", "#ff7a3d", "#4dabff", "#000000"]]),
    subtitleAnim: pick(input.subtitleAnim, ["origin", "pop", "fade", "slide", "bounce", "shake", "zoom", "none"]),
    subtitleBox: Boolean(input.subtitleAnim && input.subtitleBox),
    subtitleAlign: pick(input.subtitleAlign, ["center", "left", "right"]),
    subtitlePlace: pick(input.subtitlePlace, ["bottom", "middle", "top"]),
    boxColor: pick(input.boxColor, ["#333333", "#000000", "#ffffff", "#ffd400", "#35d6b0", "#ff5c8a", "#7c6cff", "#ff7a3d", "#4dabff"]),
    boxOpacity: num(input.boxOpacity, 10, 100, 60),
    plan: input.subtitleAnim ? readPlan(input.plan) : null,
    edits: input.subtitleAnim && Array.isArray(input.edits) ? input.edits.slice(0, 20).map(readEdit) : null,
    cutouts: input.subtitleAnim ? readCutouts(input.cutouts, userId) : [],
    uppercase: Boolean(input.uppercase),
    subtitleSize: num(input.subtitleSize, 60, 160, 100),
    music,
    musicVolume: num(input.musicVolume, 0, 100, 25),
    voiceVolume: num(input.voiceVolume, 0, 200, 100),
  };
}

// Découpage du texte : phrases pour la voix, petits groupes pour les sous-titres
export function splitSentences(text) {
  const sentences = text.split(/(?<=[.!?…])\s+|\n+/).map((s) => s.trim()).filter((s) => /[\p{L}\p{N}]/u.test(s));
  // Une phrase très longue sans ponctuation est coupée
  return sentences.flatMap((s) => (s.length <= 600 ? [s] : s.match(/.{1,600}(\s|$)|\S{600}/g).map((x) => x.trim())));
}
export function splitCaptions(sentence) {
  const chunks = [];
  let current = [];
  for (const word of sentence.split(/\s+/)) {
    if (current.length && (current.length >= 6 || [...current, word].join(" ").length > 34)) {
      chunks.push(current.join(" "));
      current = [];
    }
    current.push(word);
    if (/[,;:]$/.test(word) && current.length >= 3) {
      chunks.push(current.join(" "));
      current = [];
    }
  }
  if (current.length) chunks.push(current.join(" "));
  return chunks;
}
// Répartit la durée d'une phrase entre ses sous-titres, selon leur longueur
function timeCaptions(sentence, start, length) {
  const chunks = splitCaptions(sentence);
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  let cursor = start;
  return chunks.map((text) => {
    const end = cursor + (length * text.length) / total;
    const caption = { text, start: cursor, end };
    cursor = end;
    return caption;
  });
}

// Génère la voix phrase par phrase : chaque début de phrase est ainsi calé exactement
async function buildVoice(settings, work, offset, report) {
  const sentences = splitSentences(settings.script);
  if (!sentences.length) throw new UserError("Écris un texte, ou choisis « Sans voix ».");
  const pause = Buffer.alloc(Math.round(RATE * 0.25) * 2);
  const parts = [];
  const captions = [];
  let cursor = offset;
  for (const [index, sentence] of sentences.entries()) {
    const mp3 = path.join(work, "sentence.mp3");
    const raw = path.join(work, "sentence.pcm");
    await synthesizeVoice(sentence.replace(MARKS, "").replace(HOOK_MARKS, ""), settings.voice, settings.speed, mp3).catch((error) => {
      // Message clair pour ElevenLabs (clé refusée, crédits épuisés…)
      if (isElevenVoice(settings.voice)) throw new UserError(error instanceof Error ? error.message : "ElevenLabs ne répond pas.");
      throw error;
    });
    await ffmpeg(["-i", mp3, "-f", "s16le", "-ac", "1", "-ar", String(RATE), raw]);
    const pcm = fs.readFileSync(raw);
    const length = pcm.length / 2 / RATE;
    captions.push(...timeCaptions(sentence, cursor, length));
    parts.push(pcm, pause);
    cursor += length + pause.length / 2 / RATE;
    if (cursor > MAX_SECONDS) throw new UserError("La narration dépasse 10 minutes. Raccourcis le texte ou accélère la voix.");
    report(Math.round(((index + 1) / sentences.length) * 40));
  }
  const file = path.join(work, "voice.pcm");
  fs.writeFileSync(file, Buffer.concat(parts));
  return { file, captions, end: cursor };
}

function assTime(seconds) {
  const cs = Math.round(seconds * 100);
  const pad = (n) => String(n).padStart(2, "0");
  return `${Math.floor(cs / 360000)}:${pad(Math.floor(cs / 6000) % 60)}:${pad(Math.floor(cs / 100) % 60)}.${pad(cs % 100)}`;
}
// Les caractères de commande sont retirés du texte saisi
const assText = (text) => text.replace(/[{}\\]/g, "").replace(/\s+/g, " ");

// Mise en forme des mots : une marque invisible devant le mot (1 gras, 2 italique, 4 souligné, 8 barré, 16 retour à la ligne)
const MARKS = /[\uE000-\uE01F]/g;

function markWords(script, marks) {
  if (!Array.isArray(marks) || marks.length === 0) return script;
  let i = 0;
  return script.replace(/\S+/g, (word) => {
    const flags = i < 5000 ? Math.trunc(Number(marks[i]) || 0) & 31 : 0;
    i++;
    return flags ? String.fromCharCode(0xe000 + flags) + word : word;
  });
}

function formatWords(words, baseBold, wrap = (w) => w) {
  let out = "";
  words.forEach((raw, j) => {
    const flags = raw.charCodeAt(0) - 0xe000;
    const marked = flags > 0 && flags < 32;
    let tagged = wrap(marked ? raw.slice(1) : raw, j);
    if (marked && flags & 15) {
      const on = (flags & 1 ? "\\b1" : "") + (flags & 2 ? "\\i1" : "") + (flags & 4 ? "\\u1" : "") + (flags & 8 ? "\\s1" : "");
      const off = (flags & 1 ? `\\b${baseBold}` : "") + (flags & 2 ? "\\i0" : "") + (flags & 4 ? "\\u0" : "") + (flags & 8 ? "\\s0" : "");
      tagged = `{${on}}${tagged}{${off}}`;
    }
    out += tagged;
    if (j < words.length - 1) out += marked && flags & 16 ? "\\N" : " ";
  });
  return out;
}

// #rrggbb vers la couleur ASS &HBBGGRR&
const assColor = (hex) => `&H${hex.slice(5, 7)}${hex.slice(3, 5)}${hex.slice(1, 3)}&`.toUpperCase();

// Bulle derrière le texte (BorderStyle 3 = rectangle) ou contour noir d'origine
function boxStyle(settings, sub) {
  if (!settings.subtitleBox) return "&H60000000,&H80000000,0,0,0,0,100,100,0,0,1,2,2,5";
  const alpha = Math.round(255 - (settings.boxOpacity * 255) / 100).toString(16).padStart(2, "0").toUpperCase();
  const color = assColor(settings.boxColor).slice(2, -1);
  return `&H${alpha}${color},&H${alpha}${color},0,0,0,0,100,100,0,0,3,${Math.round(sub * 0.28)},0,5`;
}

// Façon dont chaque groupe de mots apparaît à l'écran
function appear(anim, x, y, H, an = 5) {
  const at = `\\an${an}\\pos(${x},${y})`;
  if (anim === "origin") return `${at}\\fad(220,60)`; // apparition d'origine (Récit en images)
  if (anim === "fade") return `${at}\\fad(250,0)`;
  if (anim === "shake") return `${at}\\t(0,60,\\frz5)\\t(60,120,\\frz-5)\\t(120,180,\\frz3)\\t(180,240,\\frz0)`;
  if (anim === "zoom") return `${at}\\alpha&HFF&\\fscx165\\fscy165\\t(0,200,\\alpha&H00&\\fscx100\\fscy100)`;
  if (anim === "slide") return `\\an${an}\\move(${x},${Math.round(y + H * 0.03)},${x},${y},0,180)\\fad(120,0)`;
  if (anim === "pop") return `${at}\\fscx55\\fscy55\\t(0,110,\\fscx110\\fscy110)\\t(110,190,\\fscx100\\fscy100)`;
  if (anim === "bounce") return `${at}\\t(0,90,\\fscx122\\fscy122)\\t(90,170,\\fscx92\\fscy92)\\t(170,240,\\fscx100\\fscy100)`;
  return at;
}

// Style CapCut : coupe les sous-titres en petits groupes de mots
function shortCaptions(captions, size) {
  return captions.flatMap((c) => {
    const words = c.text.split(" ");
    if (words.length <= size) return [c];
    const groups = [];
    for (let i = 0; i < words.length; i += size) groups.push(words.slice(i, i + size).join(" "));
    let cursor = c.start;
    return groups.map((text) => {
      const end = cursor + ((c.end - c.start) * text.length) / c.text.length;
      const part = { text, start: cursor, end };
      cursor = end;
      return part;
    });
  });
}

// ----- Effets d'accroche (hooks) : un mot, ses lettres ou une image qui grossit au moment où le mot est dit -----
// Le mot choisi reçoit une marque invisible (U+E040 + numéro de l'effet) qui suit le texte jusqu'aux sous-titres.
const HOOK_MARKS = /[\uE040-\uE04F]/g;
const MAX_HOOKS = 12;

function readHooks(list, userId) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_HOOKS).map((h) => {
    const target = pick(h?.target, ["word", "letters", "image"]);
    return {
      word: Math.trunc(num(h?.word, 0, 5000, 0)),
      target,
      effect: pick(h?.effect, ["boom", "soft"]),
      seconds: num(h?.seconds, 0.6, 5, 1.5),
      image: target === "image" ? findUpload(userId, h?.image, "image") : null,
    };
  });
}

// Place la marque de chaque effet devant son mot
function markHooks(script, list) {
  if (!Array.isArray(list) || list.length === 0) return script;
  const byWord = new Map();
  list.slice(0, MAX_HOOKS).forEach((h, k) => {
    const w = Math.trunc(Number(h?.word));
    if (Number.isFinite(w) && w >= 0 && !byWord.has(w)) byWord.set(w, k);
  });
  let i = 0;
  return script.replace(/\S+/g, (word) => {
    const k = byWord.get(i++);
    return k === undefined ? word : String.fromCharCode(0xe040 + k) + word;
  });
}

// Retrouve l'instant où chaque mot marqué est prononcé, puis enlève les marques des sous-titres
function extractHooks(settings, captions) {
  const found = [];
  const clean = captions.map((c) => {
    if (!/[\uE040-\uE04F]/.test(c.text)) return c;
    const words = c.text.split(" ");
    const visible = (w) => w.replace(HOOK_MARKS, "").replace(MARKS, "");
    const weight = words.reduce((sum, w) => sum + visible(w).length + 1, 0);
    let cursor = c.start;
    for (const w of words) {
      const m = w.match(/[\uE040-\uE04F]/);
      if (m) {
        const k = m[0].charCodeAt(0) - 0xe040;
        const hook = settings.hooks?.[k];
        if (hook) {
          const start = settings.title ? Math.max(cursor, settings.introSeconds) : cursor;
          found.push({ ...hook, start, end: start + hook.seconds, text: visible(w).replace(/^[«"'(]+|[.,;:!?…»"')]+$/g, "") });
        }
      }
      cursor += ((c.end - c.start) * (visible(w).length + 1)) / weight;
    }
    return { ...c, text: c.text.replace(HOOK_MARKS, "") };
  });
  // Un effet s'arrête quand le suivant commence (pas deux gros mots l'un sur l'autre)
  found.sort((a, b) => a.start - b.start);
  found.forEach((h, i) => {
    const next = found.slice(i + 1).find((n) => (n.target === "image") === (h.target === "image"));
    if (next && next.start < h.end) h.end = Math.max(h.start + 0.3, next.start);
    h.seconds = h.end - h.start;
  });
  return { captions: clean, hooks: found };
}

// Textes et flashs des effets dans le fichier de sous-titres
function hookEvents(settings, hooks, W, H, sub, event) {
  const color = assColor(settings.highlightColor);
  for (const h of hooks) {
    const ms = Math.round(h.seconds * 1000);
    if (h.effect === "boom") {
      // Flash blanc d'un quart de seconde : l'effet « boom »
      event(h.start, h.start + 0.25, "Caption", `{\\an7\\pos(0,0)\\p1\\bord0\\shad0\\c&HFFFFFF&\\alpha&H55&\\t(0,250,\\alpha&HFF&)}m 0 0 l ${W} 0 ${W} ${H} 0 ${H}{\\p0}`);
    }
    if (h.target === "image" || !h.text) continue;

    const text = assText(h.text.toLocaleUpperCase("fr-FR"));
    const y = Math.round(H * (settings.format === "vertical" ? 0.34 : 0.2));
    const grow = h.target === "letters" ? 1.15 : h.effect === "boom" ? 1.4 : 1.24; // grossissement maximum de l'effet
    const big = Math.round(Math.min(sub * 2.3, (W * 0.9) / grow / Math.max(1, text.length * 0.62)));
    const head = `\\an5\\q2\\pos(${W / 2},${y})\\b1\\bord${Math.max(4, Math.round(big * 0.07))}\\fs${big}\\c${color}`;

    if (h.target === "word") {
      const anim =
        h.effect === "boom"
          ? `\\fscx20\\fscy20\\t(0,120,\\fscx140\\fscy140)\\t(120,230,\\fscx100\\fscy100)\\t(0,60,\\frz-6)\\t(60,140,\\frz4)\\t(140,220,\\frz0)\\fad(0,150)`
          : `\\alpha&HFF&\\fscx75\\fscy75\\t(0,450,0.6,\\alpha&H00&\\fscx112\\fscy112)\\t(450,${ms},\\fscx124\\fscy124)\\fad(0,250)`;
      event(h.start, h.end, "Caption", `{${head}${anim}}${text}`);
      continue;
    }

    // Lettre par lettre : chaque lettre grossit l'une après l'autre
    const step = h.effect === "boom" ? 55 : 85;
    const letters = [...text]
      .map((ch, j) => {
        const t0 = j * step;
        const tag =
          h.effect === "boom"
            ? `\\alpha&HFF&\\fscx100\\fscy100\\t(${t0},${t0 + 1},\\alpha&H00&)\\t(${t0},${t0 + 80},\\fscx175\\fscy175)\\t(${t0 + 80},${t0 + 170},\\fscx100\\fscy100)`
            : `\\alpha&HFF&\\fscx60\\fscy60\\t(${t0},${t0 + 260},0.7,\\alpha&H00&\\fscx100\\fscy100)`;
        return `{${tag}}${ch}`;
      })
      .join("");
    event(h.start, h.end, "Caption", `{${head}\\fad(0,200)}${letters}`);
  }
}

// Images des effets : détourées (fond transparent), elles grossissent par-dessus la vidéo
async function prepareHookImages(settings, hooks, work, W, H) {
  const layers = [];
  for (const [k, h] of hooks.entries()) {
    if (h.target !== "image" || !h.image) continue;
    const file = `hook${k}.png`;
    const boxW = Math.round(W * 0.78);
    const boxH = Math.round(H * (settings.format === "vertical" ? 0.42 : 0.62));
    await ffmpeg([...safeInput(h.image), "-vf", `scale=${boxW}:${boxH}:force_original_aspect_ratio=decrease,format=rgba`, "-frames:v", "1", path.join(work, file)]);
    const D = h.seconds.toFixed(3);
    // Taille au cours du temps (t = secondes depuis l'apparition)
    const size =
      h.effect === "boom"
        ? "if(lt(t,0.12),0.2+t/0.12*1.15,if(lt(t,0.24),1.35-(t-0.12)/0.12*0.35,1))"
        : `0.85+0.15*min(t/0.5,1)+0.08*max(t-0.5,0)/${D}`;
    const fadeIn = h.effect === "boom" ? "" : ",fade=t=in:st=0:d=0.35:alpha=1";
    layers.push({
      file,
      seconds: h.seconds,
      filter: `format=rgba${fadeIn},fade=t=out:st=${Math.max(0, h.seconds - 0.25).toFixed(3)}:d=0.25:alpha=1,scale=w='max(2,trunc(iw*${size}/2)*2)':h=-2:eval=frame,setpts=PTS+${h.start.toFixed(3)}/TB`,
      y: Math.round(H * (settings.format === "vertical" ? 0.4 : 0.45)),
    });
  }
  return layers;
}// ----- Hook d'intro : un titre qui grossit à chaque beat du début de la musique -----
const INTRO_FONTS = ["DejaVu Serif", "C059", "Liberation Sans", "Liberation Sans Narrow", "Noto Sans Display", "DejaVu Sans"];
const INTRO_COLORS = ["#ffffff", "#ffd400", "#ff7a3d", "#ff5c8a", "#35d6b0", "#4dabff", "#7c6cff"];

function readIntroHook(h, script) {
  if (!h || typeof h !== "object" || !h.on) return null;
  const fallback = script.replace(MARKS, "").replace(HOOK_MARKS, "").trim().split(/\s+/).slice(0, 3).join(" ").replace(/[.,;:!?…]+$/, "");
  const text = String(h.text || "").trim().slice(0, 60) || fallback;
  if (!text) return null;
  return {
    text,
    effect: pick(h.effect, ["boom", "soft"]),
    length: pick(String(h.length), ["auto", "4", "8", "12", "16"]),
    subtitles: Boolean(h.subtitles),
    voiceAfter: h.voiceAfter !== false,
    font: pick(h.font, INTRO_FONTS),
    color: pick(h.color, INTRO_COLORS),
    beats: [],
    end: 0,
  };
}

// Énergie de la musique toutes les 0,25 s (pour trouver le moment où elle « démarre »)
function musicEnergy(file) {
  return new Promise((resolve, reject) => {
    const child = spawn("ffmpeg", ["-v", "error", ...safeInput(file), "-t", "45", "-ac", "1", "-ar", "8000", "-f", "f32le", "pipe:1"], { stdio: ["ignore", "pipe", "ignore"] });
    const chunks = [];
    child.stdout.on("data", (c) => chunks.push(c));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) return reject(new Error("Musique illisible."));
      const buf = Buffer.concat(chunks);
      const data = new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length - (buf.length % 4)));
      const win = 2000; // 0,25 s
      const out = [];
      for (let i = 0; i + win <= data.length; i += win) {
        let s = 0;
        for (let j = i; j < i + win; j++) s += data[j] * data[j];
        out.push(Math.sqrt(s / win));
      }
      resolve(out);
    });
  });
}

// Moment où la musique « démarre » : l'énergie des 3 s suivantes dépasse nettement celle des 3 s d'avant
async function findDrop(file) {
  const e = await musicEnergy(file);
  const per = 4; // fenêtres par seconde
  const mean = (a, b) => {
    const part = e.slice(Math.max(0, a), Math.min(e.length, b));
    return part.length ? part.reduce((s, x) => s + x, 0) / part.length : 0;
  };
  let best = null;
  for (let i = 2 * per; i < Math.min(e.length - 3 * per, 30 * per); i++) {
    const before = mean(i - 3 * per, i);
    const after = mean(i, i + 3 * per);
    const ratio = after / Math.max(before, 1e-4);
    if (ratio >= 1.6 && (!best || ratio > best.ratio)) best = { ratio, t: i / per };
  }
  return best ? best.t : null;
}

// Calcule les beats du hook et l'instant où il s'arrête
async function introHookTimes(settings) {
  const h = settings.introHook;
  let period = 0.6;
  let beats = [];
  const found = settings.music ? await musicBeats(settings.music, safeInput(settings.music)).catch(() => null) : null;
  if (found && found.beats.length > 4) {
    period = found.period;
    beats = found.beats.filter((b) => b > 0.05 && b < 40);
  }
  if (beats.length < 5) beats = Array.from({ length: 60 }, (_, i) => 0.3 + i * period);

  let count = h.length === "auto" ? 0 : Number(h.length);
  if (!count) {
    const drop = settings.music ? await findDrop(settings.music).catch(() => null) : null;
    count = drop ? beats.filter((b) => b < drop - period * 0.3).length : 8;
  }
  count = Math.min(Math.max(count, 3), 24, beats.length - 1);
  h.beats = beats.slice(0, count);
  h.end = Math.min(Math.max(beats[count] ?? h.beats[h.beats.length - 1] + period, 1), 20);
  console.log(`Hook d'intro : ${count} beats, fin à ${h.end.toFixed(2)} s`);
}

// Le titre du hook dans le fichier de sous-titres
function introHookEvents(settings, W, H, sub, event) {
  const h = settings.introHook;
  if (!h || !h.beats.length) return;
  const text = assText(h.text.toLocaleUpperCase("fr-FR"));
  const size = Math.round(Math.min(sub * 2.6, (W * 0.9) / 1.12 / Math.max(1, text.length * 0.62)));
  const head = `\\an5\\q2\\pos(${W / 2},${Math.round(H * 0.5)})\\fn${h.font}\\b1\\bord${Math.max(3, Math.round(size * 0.05))}\\shad3\\c${assColor(h.color)}\\fs${size}`;
  const from = 32; // taille de départ en %

  if (h.effect === "soft") {
    event(0, h.end, "Caption", `{${head}\\fscx${from}\\fscy${from}\\fad(200,80)\\t(0,${Math.round(h.end * 1000)},\\fscx100\\fscy100)}${text}`);
    return;
  }
  // Boom : un saut de taille à chaque beat, avec un petit « punch »
  const times = [0, ...h.beats.filter((b) => b > 0.15)];
  times.forEach((t, i) => {
    const end = times[i + 1] ?? h.end;
    if (end - t < 0.05) return;
    const s = times.length > 1 ? from + ((100 - from) * i) / (times.length - 1) : 100;
    const punch = Math.round(s * 1.12);
    event(t, end, "Caption", `{${head}\\fscx${punch}\\fscy${punch}\\t(0,110,\\fscx${Math.round(s)}\\fscy${Math.round(s)})}${text}`);
  });
}// ----- Images indépendantes (personnage, objet…) : elles entrent à l'écran depuis un côté et restent à leur place -----
const MAX_CUTOUTS = 5;

function readCutouts(list, userId) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_CUTOUTS).map((c) => ({
    file: findUpload(userId, c?.image, "image"),
    entrance: pick(c?.entrance, ["bottom", "top", "left", "right", "fade", "pop"]),
    x: pick(c?.x, ["left", "center", "right"]),
    y: pick(c?.y, ["bottom", "center", "top"]),
    height: num(c?.height, 15, 100, 60),
    start: num(c?.start, 0, MAX_SECONDS, 0),
    duration: num(c?.duration, 0, MAX_SECONDS, 0), // 0 = jusqu'à la fin
    speed: num(c?.speed, 0.2, 3, 0.8),
    tint: pick(c?.tint, ["none", "red", "gold", "blue", "bw"]),
  }));
}

// Couleur des images indépendantes (comme le duo rouge sur fond noir et blanc)
const CUTOUT_TINTS = {
  none: "",
  red: ",colorchannelmixer=rr=0.404:rg=0.792:rb=0.154:gr=0.149:gg=0.293:gb=0.057:br=0.096:bg=0.188:bb=0.036:aa=1",
  gold: ",colorchannelmixer=rr=0.389:rg=0.763:rb=0.148:gr=0.299:gg=0.587:gb=0.114:br=0.135:bg=0.264:bb=0.051:aa=1",
  blue: ",colorchannelmixer=rr=0.135:rg=0.264:rb=0.051:gr=0.224:gg=0.440:gb=0.086:br=0.404:bg=0.792:bb=0.154:aa=1",
  bw: ",colorchannelmixer=rr=0.299:rg=0.587:rb=0.114:gr=0.299:gg=0.587:gb=0.114:br=0.299:bg=0.587:bb=0.114:aa=1",
};

// Prépare chaque image et le morceau de filtre qui la fait entrer (et sortir) au bon moment
async function prepareCutouts(settings, work, total, W, H) {
  const layers = [];
  for (const [k, c] of settings.cutouts.entries()) {
    const file = `cutout${k}.png`;
    const boxH = Math.round((H * c.height) / 100);
    await ffmpeg([...safeInput(c.file), "-vf", `scale=${Math.round(W * 0.92)}:${boxH}:force_original_aspect_ratio=decrease,format=rgba${CUTOUT_TINTS[c.tint]}`, "-frames:v", "1", path.join(work, file)]);

    const S = c.start.toFixed(3);
    const D = c.speed.toFixed(3);
    const E = c.duration > 0 ? Math.min(c.start + c.duration, total) : null;
    // p : 0 → 1 pendant l'entrée (et 1 → 0 pendant la sortie), e : même chose en douceur (ralentit à la fin)
    const p = E ? `min(clip((t-${S})/${D},0,1),clip((${E.toFixed(3)}-t)/${D},0,1))` : `clip((t-${S})/${D},0,1)`;
    const e = `(1-pow(1-${p},3))`;
    const X = { left: "W*0.04", center: "(W-w)/2", right: "W-w-W*0.04" }[c.x];
    const Y = { bottom: "H-h", center: "(H-h)/2", top: "H*0.04" }[c.y];
    let x = X;
    let y = Y;
    if (c.entrance === "bottom") y = `H+((${Y})-H)*${e}`;
    if (c.entrance === "top") y = `-h+((${Y})+h)*${e}`;
    if (c.entrance === "left") x = `-w+((${X})+w)*${e}`;
    if (c.entrance === "right") x = `W+((${X})-W)*${e}`;

    let filter = "format=rgba";
    if (c.entrance === "fade") {
      filter += `,fade=t=in:st=${S}:d=${D}:alpha=1`;
      if (E) filter += `,fade=t=out:st=${Math.max(c.start, E - c.speed).toFixed(3)}:d=${D}:alpha=1`;
    }
    if (c.entrance === "pop") {
      const size = `if(lt(${p},0.7),0.3+0.85*${p}/0.7,1.15-0.15*(${p}-0.7)/0.3)`;
      filter += `,scale=w='max(2,trunc(iw*${size}/2)*2)':h=-2:eval=frame`;
    }
    const enable = E ? `between(t,${S},${E.toFixed(3)})` : `gte(t,${S})`;
    layers.push({ file, filter, x, y, enable });
  }
  return layers;
}function buildAss(settings, rawCaptions, W, H) {
  const { captions, hooks } = extractHooks(settings, rawCaptions);
  // Taille en proportion de la scène (plus petite en vertical plein écran, qui est très haut)
  const sub = Math.round((H * (settings.format === "vertical" ? 0.042 : 0.078) * settings.subtitleSize) / 100);
  const lines = [
    "[Script Info]", "ScriptType: v4.00+", `PlayResX: ${W}`, `PlayResY: ${H}`, "WrapStyle: 0", "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Title,DejaVu Serif,${Math.round(H * 0.13)},&H00FFFFFF,&H00FFFFFF,&H80000000,&H80000000,0,0,0,0,100,100,1,0,1,1,2,5,${Math.round(W * 0.05)},${Math.round(W * 0.05)},0,1`,
    `Style: Caption,${settings.subtitleFont},${sub},&H00${assColor(settings.subtitleColor).slice(2, -1)},&H00FFFFFF,${boxStyle(settings, sub)},${Math.round(W * 0.08)},${Math.round(W * 0.08)},0,1`,
    "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ];
  const event = (start, end, style, text) => lines.push(`Dialogue: 0,${assTime(start)},${assTime(end)},${style},,0,0,0,,${text}`);
  const introEnd = settings.introSeconds;
  if (settings.title && introEnd > 0) {
    event(0, introEnd, "Title", `{\\an5\\pos(${W / 2},${H / 2})\\fscx35\\fscy35\\fad(500,200)\\t(0,${Math.round(introEnd * 850)},\\fscx100\\fscy100)}${assText(settings.title)}`);
  }
  if (settings.plan?.hook && settings.plan.hookText) {
    const hook = assText(settings.plan.hookText.toLocaleUpperCase("fr-FR"));
    event(0, settings.plan.hook.seconds, "Caption", `{\\an5\\pos(${W / 2},${Math.round(H * 0.3)})\\b1\\bord6\\fs${Math.round(sub * 1.6)}\\c&H00D4FF&\\fad(150,150)}${hook}`);
  }
  if (settings.subtitles) {
    // Hauteur et alignement choisis par l'utilisateur (\an4 = gauche, \an5 = centre, \an6 = droite)
    const y = Math.round(H * { bottom: settings.format === "vertical" ? 0.68 : 0.42, middle: 0.5, top: settings.format === "vertical" ? 0.22 : 0.15 }[settings.subtitlePlace]);
    const an = { left: 4, center: 5, right: 6 }[settings.subtitleAlign];
    const x = { left: Math.round(W * 0.08), center: W / 2, right: Math.round(W * 0.92) }[settings.subtitleAlign];
    const style = settings.subtitleStyle;
    const size = style === "word" ? 1 : style === "capcut" ? 3 : 99; // mots maximum à l'écran
    for (const c of style === "classic" ? captions : shortCaptions(captions, size)) {
      // pas par-dessus le titre, ni pendant le hook d'intro si l'utilisateur ne veut pas de sous-titres
      const start = Math.max(settings.title ? Math.max(c.start, introEnd) : c.start, settings.introHook && !settings.introHook.subtitles ? settings.introHook.end : 0);
      if (c.end - start < 0.08) continue;
      const text = assText(settings.uppercase ? c.text.toLocaleUpperCase("fr-FR") : c.text);
      const pos = `\\an${an}\\pos(${x},${y})`;
      const enter = appear(settings.subtitleAnim, x, y, H, an);
      if (style === "classic") {
        event(start, c.end, "Caption", `{${enter}}${formatWords(text.split(" "), 0)}`);
        continue;
      }
      const bold = style === "karaoke" ? "" : settings.subtitleBox ? "\\b1" : "\\b1\\bord5";
      if (style === "word") {
        // Un gros mot à la fois qui « saute » à l'écran
        event(start, c.end, "Caption", `{${enter}${bold}\\fs${Math.round(sub * 1.25)}}${formatWords([text], 1)}`);
        continue;
      }
      // CapCut et karaoké : le groupe apparaît d'abord en entier avec l'animation choisie
      const lead = settings.subtitleAnim === "none" ? 0 : Math.min(0.2, (c.end - start) / 3);
      const base = bold ? 1 : 0;
      if (lead) event(start, start + lead, "Caption", `{${enter}${bold}}${formatWords(text.split(" "), base)}`);
      // puis le mot prononcé change de couleur (et grossit en CapCut)
      const words = text.split(" ");
      const weight = words.reduce((sum, w) => sum + w.length + 1, 0);
      let cursor = start;
      words.forEach((word, i) => {
        const end = i === words.length - 1 ? c.end : cursor + ((c.end - start) * (word.length + 1)) / weight;
        const zoom = style === "capcut" ? "\\fscx115\\fscy115" : "";
        const line = formatWords(words, base, (w, j) =>
          j === i ? `{\\c${assColor(settings.highlightColor)}${zoom}}${w}{\\c${assColor(settings.subtitleColor)}\\fscx100\\fscy100}` : w
        );
        event(i === 0 ? start + lead : cursor, end, "Caption", `{${pos}${bold}}${line}`);
        cursor = end;
      });
    }
  }
  hookEvents(settings, hooks, W, H, sub, event);
  introHookEvents(settings, W, H, sub, event);
  return lines.join("\n") + "\n";
}

// ----- Scènes (Texte → Vidéo) -----
function readPlan(p) {
  if (!p || typeof p !== "object") return null;
  const scene = (sc, styles) => (sc && sc.on ? { seconds: num(sc.seconds, 1, 15, 5), style: pick(sc.style, styles) } : null);
  return {
    hook: scene(p.hook, ["burst", "slideshow"]),
    develop: scene(p.develop, ["slideshow", "burst"]),
    highlight: scene(p.highlight, ["slowzoom", "slideshow"]),
    main: pick(p.main, ["cinematic", "rhythm", "fixed", "cinematic2", "rhythm2", "fixed2"]),
    transition: pick(p.transition, ["cut", "fade", "flash"]),
    speed: pick(p.speed, ["normal", "slow", "fast"]),
    shuffle: Boolean(p.shuffle),
    loop: Boolean(p.loop),
    outro: Boolean(p.outro),
    beatSync: Boolean(p.beatSync),
    // Les émojis ne passent pas dans la police de la vidéo : on les retire
    hookText: String(p.hookText || "").replace(/[{}\\]|\p{Extended_Pictographic}|\uFE0F/gu, "").replace(/\s+/g, " ").trim().slice(0, 60),
    start: Math.trunc(num(p.start, 0, 19, 0)),
  };
}

function readEdit(e) {
  return {
    fit: pick(e?.fit, ["cover", "blur", "black"]),
    brightness: num(e?.brightness, 0, 200, 100),
    contrast: num(e?.contrast, 0, 200, 100),
    saturation: num(e?.saturation, 0, 200, 100),
    gray: num(e?.gray, 0, 100, 0),
    zoom: num(e?.zoom, 100, 300, 100),
    x: num(e?.x, 0, 100, 50),
    y: num(e?.y, 0, 100, 50),
  };
}

// Image retouchée : cadrage (recadrer, fond flouté ou fond noir), zoom, position et couleurs
async function prepareEdited(source, target, e, look, W, H) {
  const z = e.zoom / 100;
  const [x, y] = [e.x / 100, e.y / 100];
  const [zw, zh] = [Math.round(W * z), Math.round(H * z)];
  const flat = "[0:v]format=rgba,split[s1][s2];[s1]drawbox=c=black:t=fill[k];[k][s2]overlay=format=auto,format=rgb24";
  let graph;
  if (e.fit === "cover") {
    graph = `${flat},scale=${zw}:${zh}:force_original_aspect_ratio=increase,crop=${W}:${H}:(iw-${W})*${x}:(ih-${H})*${y}`;
  } else if (e.fit === "blur") {
    graph = `${flat},split[a][b];[a]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},gblur=sigma=40,eq=brightness=-0.12[bg];[b]scale=${zw}:${zh}:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)*${x}:(H-h)*${y}`;
  } else {
    graph = `${flat},scale=${zw}:${zh}:force_original_aspect_ratio=decrease[fg];color=black:s=${W}x${H}[bg];[bg][fg]overlay=(W-w)*${x}:(H-h)*${y}`;
  }
  const sat = look.saturation * (e.saturation / 100) * (1 - e.gray / 100);
  graph += `,eq=brightness=${(look.brightness + (e.brightness - 100) / 200).toFixed(3)}:contrast=${(look.contrast * e.contrast / 100).toFixed(3)}:saturation=${sat.toFixed(3)}`;
  if (look.sepia) graph += ",colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131";
  if (look.vignette) graph += ",vignette=angle=PI/4.5";
  await ffmpeg([...safeInput(source), "-filter_complex", graph + ",format=yuv420p", "-frames:v", "1", target]);
}

// Découpe la vidéo en plans animés : Accroche, Développement, Mise en valeur puis Vidéo principale
async function planClips(settings, work, total, W, H) {
  const p = settings.plan;
  const n = settings.images.length;
  let order = settings.images.map((_, i) => i);
  if (p.shuffle) {
    let seed = 7;
    for (let i = order.length - 1; i > 0; i--) {
      seed = (seed * 9301 + 49297) % 233280;
      const j = Math.floor((seed / 233280) * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
  }
  const first = p.start % n;
  order = [...order.slice(first), ...order.slice(0, first)];
  let k = 0;
  const nextImage = () => order[k++ % n];
  const shots = [];
  // Beat de la musique : chaque durée devient un nombre entier de temps (1, 2, 4…) pour un rythme régulier
  const found = p.beatSync && settings.music ? await musicBeats(settings.music, safeInput(settings.music)).catch(() => null) : null;
  const beat = found && found.beats.length > 4 ? found : null;
  const fit = (s) => (beat ? beat.period * Math.max(1, 2 ** Math.round(Math.log2(s / beat.period))) : s);
  const fitScene = (s) => (beat ? beat.period * Math.max(1, Math.round(s / beat.period)) : s);
  const cut = (seconds, size, motions) => {
    const length = fit(size);
    for (let t = 0, m = 0; t < seconds - 0.05; t += length, m++) {
      shots.push({ image: nextImage(), seconds: Math.min(length, seconds - t), motion: motions[m % motions.length] });
    }
  };

  let used = 0;
  for (const scene of [p.hook, p.develop, p.highlight]) {
    if (!scene) continue;
    const seconds = Math.min(fitScene(scene.seconds), Math.max(0, total - used - 1));
    if (seconds <= 0) continue;
    if (scene.style === "burst") cut(seconds, 0.4, ["punch"]);
    else if (scene.style === "slideshow") cut(seconds, 0.9, ["zoomin", "zoomout"]);
    else shots.push({ image: nextImage(), seconds, motion: "slowzoom" });
    used += seconds;
  }

  const remain = Math.max(0.5, total - used);
  const speed = { slow: 1.4, normal: 1, fast: 0.7 }[p.speed];
  if (p.main === "cinematic") {
    // Cinématique : un plan de 2,5 s par image, la caméra recule doucement
    cut(remain, 2.5 * speed, ["zoomout"]);
  } else if (p.main === "rhythm") {
    // Rythmé : coupe toutes les 0,7 s, deux cadrages différents de la même image
    const framings = [["wideL", "tightR"], ["wideR", "tightL"], ["wide", "tightC"]];
    for (let t = 0, m = 0; t < remain - 0.05; m++) {
      const image = nextImage();
      for (const motion of framings[m % framings.length]) {
        if (t >= remain - 0.05) break;
        const seconds = Math.min(fit(0.7 * speed), remain - t);
        shots.push({ image, seconds, motion });
        t += seconds;
      }
    }
  } else if (p.main === "rhythm2") {
    // Rythmé 2.0 : un coup par temps (punch gauche, punch droite, secousse, plongée avec flash)
    const moves = ["punchL", "punchR", "shake", "drop"];
    for (let t = 0, m = 0; t < remain - 0.05; m++) {
      const image = nextImage();
      for (const motion of [moves[(2 * m) % 4], moves[(2 * m + 1) % 4]]) {
        if (t >= remain - 0.05) break;
        const seconds = Math.min(fit(0.5 * speed), remain - t);
        shots.push({ image, seconds, motion });
        t += seconds;
      }
    }
  } else if (p.main === "cinematic2") {
    // Cinématique 2.0 : mouvements fluides (accélération douce), diagonales, bandes cinéma
    cut(remain, 3 * speed, ["kbIn", "kbPan", "kbOut", "kbRise"]);
  } else if (p.main === "fixed2") {
    // Fixe 2.0 : l'image arrive avec un petit impact puis respire à peine
    cut(remain, 1.5, ["settle"]);
  } else {
    // Fixe : 1,5 s par image, aucun mouvement
    cut(remain, 1.5, ["none"]);
  }
  if (p.loop) shots[shots.length - 1].image = order[0];

  // Images calées sur le beat de la musique (la musique commence avec la vidéo et boucle)
  if (beat) shots.splice(0, shots.length, ...snapToBeats(shots, beat, total));

  // Chaque plan devient un petit clip ; les durées sont comptées en images pour ne rien décaler
  const lines = [];
  let frames = 0;
  let clock = 0;
  for (const [i, shot] of shots.entries()) {
    clock += shot.seconds;
    const count = Math.max(2, Math.round(clock * FPS) - frames);
    frames += count;
    await renderShot(work, `seg${i}.mp4`, `img${shot.image}.png`, shot.motion, count, p, W, H);
    lines.push(`file 'seg${i}.mp4'`);
  }
  return lines;
}

async function renderShot(work, name, image, motion, count, p, W, H) {
  const strength = { slow: 0.08, normal: 0.12, fast: 0.18 }[p.speed];
  const center = "x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'";
  const z = {
    none: `z=1:${center}`,
    wide: `z=1.05:${center}`,
    wideL: `z=1.25:x=0:y='ih/2-(ih/zoom/2)'`,
    wideR: `z=1.25:x='iw-iw/zoom':y='ih/2-(ih/zoom/2)'`,
    tightC: `z=1.6:${center}`,
    tightL: `z=1.6:x='(iw-iw/zoom)*0.2':y='ih/2-(ih/zoom/2)'`,
    tightR: `z=1.6:x='(iw-iw/zoom)*0.8':y='ih/2-(ih/zoom/2)'`,
    zoomin: `z='1+${strength}*on/${count}':${center}`,
    zoomout: `z='${1 + strength}-${strength}*on/${count}':${center}`,
    slowzoom: `z='1+0.2*on/${count}':${center}`,
    punch: `z='max(1,1.22-0.22*on/5)':${center}`,
    panright: `z=${1 + strength}:x='(iw-iw/zoom)*on/${count}':y='ih/2-(ih/zoom/2)'`,
    panleft: `z=${1 + strength}:x='(iw-iw/zoom)*(1-on/${count})':y='ih/2-(ih/zoom/2)'`,
    // Styles 2.0
    punchL: `z='1.25+0.2*exp(-on/3)':x='(iw-iw/zoom)*0.25':y='ih/2-(ih/zoom/2)'`,
    punchR: `z='1.25+0.2*exp(-on/3)':x='(iw-iw/zoom)*0.75':y='ih/2-(ih/zoom/2)'`,
    shake: `z=1.5:x='iw/2-(iw/zoom/2)+(iw/zoom)*0.03*sin(on*2.1)*exp(-on/6)':y='ih/2-(ih/zoom/2)+(ih/zoom)*0.03*cos(on*1.7)*exp(-on/6)'`,
    drop: `z='1+0.6*(on/${count})*(on/${count})':${center}`,
    kbIn: `z='1+0.18*EASE':x='(iw-iw/zoom)*(0.3+0.3*EASE)':y='(ih-ih/zoom)*(0.3+0.25*EASE)'`,
    kbPan: `z=1.2:x='(iw-iw/zoom)*EASE':y='ih/2-(ih/zoom/2)'`,
    kbOut: `z='1.2-0.2*EASE':x='(iw-iw/zoom)*(0.7-0.25*EASE)':y='(ih-ih/zoom)*(0.6-0.15*EASE)'`,
    kbRise: `z=1.15:x='iw/2-(iw/zoom/2)':y='(ih-ih/zoom)*(1-EASE)'`,
    settle: `z='1+0.08*exp(-on/4)+0.015*on/${count}':${center}`,
  }[motion].replaceAll("EASE", `(1-cos(PI*on/${count}))/2`);
  const long = count >= FPS * 0.3;
  const transition =
    p.transition === "fade" && long ? ",fade=t=in:st=0:d=0.25"
    : p.transition === "flash" && long ? ",fade=t=in:st=0:d=0.12:color=white"
    : "";
  // Styles 2.0 : bandes cinéma, fondu depuis le noir, petit flash d'impact
  const bars = ",drawbox=x=0:y=0:w=iw:h=ih*0.08:color=black:t=fill,drawbox=x=0:y=ih*0.92:w=iw:h=ih*0.08:color=black:t=fill";
  const extra =
    motion.startsWith("kb") ? bars + (p.transition === "cut" ? ",fade=t=in:st=0:d=0.3" : "")
    : motion === "settle" || motion === "drop" ? ",fade=t=in:st=0:d=0.1:color=white"
    : "";
  await ffmpeg(
    ["-i", image, "-vf", `scale=${W * 2}:${H * 2},zoompan=${z}:d=${count}:s=${W}x${H}:fps=${FPS}${transition}${extra},format=yuv420p`,
      "-frames:v", String(count), "-c:v", "libx264", "-preset", "ultrafast", "-crf", "18", "-r", String(FPS), name],
    { cwd: work }
  );
}

// Prépare chaque image une seule fois : cadrage puis couleurs
async function prepareImage(source, target, settings, W, H) {
  const { look, fit } = settings;
  const frame =
    fit === "cover"
      ? `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H}`
      : `scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:black`;
  const filters = [
    // fond noir sous les zones transparentes
    `[0:v]${frame.replace(":black", ":black@0")},format=rgba[img];color=black:s=${W}x${H}[bg];[bg][img]overlay=format=auto,format=rgb24`,
    `eq=brightness=${look.brightness}:contrast=${look.contrast}:saturation=${look.saturation}`,
  ];
  if (look.sepia) filters.push("format=rgb24,colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131");
  if (look.vignette) filters.push("vignette=angle=PI/4.5");
  await ffmpeg([...safeInput(source), "-filter_complex", filters.join(",") + ",format=yuv420p", "-frames:v", "1", target]);
}

async function render(settings, work, output, report) {
  const [W, H] = settings.format === "vertical" ? [1080, 1920] : settings.format === "wide" ? [1920, 1080] : [1080, 608];
  const introSeconds = settings.introSeconds;

  // Hook d'intro : beats de la musique et moment où il s'arrête
  if (settings.introHook) await introHookTimes(settings);
  const hookDelay = settings.introHook?.voiceAfter ? settings.introHook.end : 0;

  // 1. Voix et sous-titres
  let voice = null;
  let captions = [];
  let total;
  if (settings.voice) {
    voice = await buildVoice(settings, work, (settings.voiceAfterIntro ? introSeconds : 0) + hookDelay, report);
    captions = voice.captions;
    total = Math.min(Math.max(voice.end + 0.8, introSeconds + settings.imageSeconds), MAX_SECONDS);
  } else {
    total = Math.max(settings.duration, Math.min(introSeconds + 1, MAX_SECONDS));
    const sentences = splitSentences(settings.script);
    const letters = sentences.join("").length;
    let cursor = (settings.title ? introSeconds : 0) + hookDelay;
    const available = total - cursor;
    for (const sentence of sentences) {
      const length = (available * sentence.length) / letters;
      captions.push(...timeCaptions(sentence, cursor, length));
      cursor += length;
    }
  }

  // 2. Images
  for (const [i, source] of settings.images.entries()) {
    const target = path.join(work, `img${i}.png`);
    if (settings.edits?.[i]) await prepareEdited(source, target, settings.edits[i], settings.look, W, H);
    else await prepareImage(source, target, settings, W, H);
  }
  if (settings.intro) await prepareImage(settings.intro, path.join(work, "intro.png"), settings, W, H);
  report(45);

  // Liste des images dans l'ordre, en comptant en images vidéo pour éviter tout décalage
  const list = [];
  const totalFrames = Math.ceil(total * FPS);
  let frame = 0;
  const add = (name, until) => {
    const end = Math.min(Math.round(until), totalFrames);
    if (end > frame) list.push(`file '${name}'\nduration ${((end - frame) / FPS).toFixed(6)}`);
    frame = Math.max(frame, end);
  };
  if (introSeconds > 0) add(settings.intro ? "intro.png" : "img0.png", introSeconds * FPS);
  if (settings.plan) {
    list.push(...(await planClips(settings, work, total, W, H)));
  } else {
    const loopStart = frame;
    let last = "img0.png";
    for (let i = 0; frame < totalFrames; i++) {
      last = `img${i % settings.images.length}.png`;
      add(last, loopStart + (i + 1) * settings.imageSeconds * FPS);
    }
    list.push(`file '${last}'`);
  }
  fs.writeFileSync(path.join(work, "list.txt"), list.join("\n") + "\n");
  fs.writeFileSync(path.join(work, "text.ass"), buildAss(settings, captions, W, H));
  const hookLayers = settings.hooks.length ? await prepareHookImages(settings, extractHooks(settings, captions).hooks, work, W, H) : [];

  // 3. Assemblage
  const inputs = ["-f", "concat", "-safe", "1", "-i", "list.txt"];
  let count = 1;
  const graph = [`[0:v]fps=${FPS},format=yuv420p[base]`];
  let current = "base";

  if (settings.overlay) {
    const o = settings.overlay;
    // L'image indépendante n'est pas assombrie et garde sa transparence
    await ffmpeg([...safeInput(o.file), "-vf", `scale=${W}:${Math.round((H * o.height) / 100)}:force_original_aspect_ratio=decrease,format=rgba`, "-frames:v", "1", path.join(work, "overlay.png")]);
    inputs.push("-loop", "1", "-framerate", String(FPS), "-i", "overlay.png");
    const margin = Math.round(W * 0.03);
    const x = { left: margin, center: "(W-w)/2", right: `W-w-${margin}` }[o.x];
    const y = { bottom: "H-h", center: "(H-h)/2", top: 0 }[o.y];
    const fade = o.fade > 0 ? `,fade=t=in:st=${o.start}:d=${o.fade}:alpha=1` : "";
    graph.push(`[${count}:v]format=rgba${fade}[layer]`);
    graph.push(`[${current}][layer]overlay=x=${x}:y=${y}:enable='gte(t,${o.start})':eof_action=repeat[withlayer]`);
    current = "withlayer";
    count++;
  }

  // Images indépendantes (personnages, objets…), sous les effets et les sous-titres
  for (const layer of await prepareCutouts(settings, work, total, W, H)) {
    inputs.push("-loop", "1", "-framerate", String(FPS), "-t", total.toFixed(3), "-i", layer.file);
    graph.push(`[${count}:v]${layer.filter}[co${count}]`);
    graph.push(`[${current}][co${count}]overlay=x='${layer.x}':y='${layer.y}':eval=frame:enable='${layer.enable}'[withco${count}]`);
    current = `withco${count}`;
    count++;
  }

  // Images des effets d'accroche, par-dessus la vidéo et sous les sous-titres
  for (const layer of hookLayers) {
    inputs.push("-loop", "1", "-framerate", String(FPS), "-t", layer.seconds.toFixed(3), "-i", layer.file);
    graph.push(`[${count}:v]${layer.filter}[hk${count}]`);
    graph.push(`[${current}][hk${count}]overlay=x='(W-w)/2':y='${layer.y}-h/2':eval=frame:eof_action=pass[withhook${count}]`);
    current = `withhook${count}`;
    count++;
  }

  const pad = settings.format === "band" ? ",pad=1080:1920:0:656:black" : "";
  const outro = settings.plan?.outro ? `,fade=t=out:st=${Math.max(0, total - 0.8).toFixed(3)}:d=0.8` : "";
  graph.push(`[${current}]ass=text.ass${pad}${outro},format=yuv420p[vout]`);

  const audio = [];
  if (voice) {
    inputs.push("-f", "s16le", "-ar", String(RATE), "-ac", "1", "-i", "voice.pcm");
    const delay = Math.round(((settings.voiceAfterIntro ? introSeconds : 0) + hookDelay) * 1000);
    graph.push(`[${count}:a]volume=${settings.voiceVolume / 100},adelay=${delay}:all=1,apad[voice]`);
    audio.push("[voice]");
    count++;
  }
  if (settings.music) {
    inputs.push("-stream_loop", "-1", ...safeInput(settings.music));
    const fadeStart = Math.max(0, total - 2).toFixed(3);
    graph.push(`[${count}:a]aresample=${RATE},volume=${settings.musicVolume / 100},afade=t=out:st=${fadeStart}:d=2[music]`);
    audio.push("[music]");
    count++;
  }
  if (audio.length === 2) graph.push(`${audio.join("")}amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.95:level=false[aout]`);
  else if (audio.length === 1) graph.push(`${audio[0]}alimiter=limit=0.95:level=false[aout]`);

  const args = [...inputs, "-filter_complex", graph.join(";"), "-map", "[vout]"];
  if (audio.length) args.push("-map", "[aout]", "-c:a", "aac", "-b:a", "160k", "-ar", String(RATE), "-ac", "2");
  args.push("-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-r", String(FPS), "-t", total.toFixed(3), "-movflags", "+faststart", "-progress", "pipe:1", output);

  await ffmpeg(args, {
    cwd: work,
    onLine: (line) => {
      const match = line.match(/^out_time_us=(\d+)/);
      if (match) report(45 + Math.min(54, Math.round((Number(match[1]) / 1e6 / total) * 54)));
    },
  });
  return total;
}

// Une seule vidéo à la fois sur le serveur, et une seule par utilisateur dans la file
const jobs = new Map();
let queue = Promise.resolve();

async function startRender(req, res, userId) {
  let input;
  try {
    input = JSON.parse((await readBody(req, 100_000)).toString("utf8"));
  } catch (error) {
    if (error instanceof UserError) throw error;
    throw new UserError("Réglages invalides.");
  }
  const settings = readSettings(input, userId);
  if ([...jobs.values()].some((j) => j.userId === userId && (j.status === "waiting" || j.status === "running"))) {
    throw new UserError("Une de tes vidéos est déjà en préparation.", 409);
  }

  const outDir = path.join(RENDERS, userId);
  fs.mkdirSync(outDir, { recursive: true });
  cleanOld(outDir);

  const id = crypto.randomUUID();
  const job = { userId, status: "waiting", progress: 0, error: "", file: path.join(outDir, `${id}.mp4`), seconds: 0 };
  jobs.set(id, job);

  queue = queue.then(async () => {
    const work = path.join(outDir, `${id}-work`);
    fs.mkdirSync(work, { recursive: true });
    job.status = "running";
    try {
      job.seconds = await render(settings, work, job.file, (p) => (job.progress = p));
      job.status = "done";
      job.progress = 100;
    } catch (error) {
      console.error("Erreur de rendu :", error.message);
      job.status = "error";
      job.error =
        error instanceof UserError ? error.message
        : error.code === "ENOENT" ? "Piper ou ffmpeg est introuvable sur le serveur."
        : "La vidéo n'a pas pu être créée. Regarde le terminal du serveur.";
      fs.rmSync(job.file, { force: true });
    } finally {
      fs.rmSync(work, { recursive: true, force: true });
    }
  });

  return json(res, 202, { id });
}

function sendVideo(req, res, job) {
  if (job.status !== "done" || !fs.existsSync(job.file)) throw new UserError("Vidéo indisponible.", 404);
  const size = fs.statSync(job.file).size;
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "");
  const start = range ? Number(range[1]) : 0;
  const end = range && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start > end) {
    res.writeHead(416, { "Content-Range": `bytes */${size}` });
    return res.end();
  }
  res.writeHead(range ? 206 : 200, {
    "Content-Type": "video/mp4",
    "Content-Length": end - start + 1,
    "Accept-Ranges": "bytes",
    ...(range ? { "Content-Range": `bytes ${start}-${end}/${size}` } : {}),
  });
  fs.createReadStream(job.file, { start, end }).on("error", () => res.destroy()).pipe(res);
}

export async function handleStory(req, res, user) {
  const url = new URL(req.url, "http://local").pathname;
  try {
    if (req.method === "GET" && url === "/api/story/music") return json(res, 200, { music: listMusic() });

    // Écouter un son du site (seulement un nom présent dans la liste)
    if (req.method === "GET" && url.startsWith("/api/story/music/")) {
      const name = decodeURIComponent(url.slice("/api/story/music/".length));
      if (!listMusic().includes(name)) throw new UserError("Son introuvable.", 404);
      const types = { mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", m4a: "audio/mp4" };
      const file = path.join(LIBRARY, name);
      res.writeHead(200, { "Content-Type": types[path.extname(name).slice(1).toLowerCase()], "Content-Length": fs.statSync(file).size });
      return fs.createReadStream(file).on("error", () => res.destroy()).pipe(res);
    }
    if (req.method === "POST" && url === "/api/story/upload") return await upload(req, res, user.id);
    if (req.method === "POST" && url === "/api/story/render") return await startRender(req, res, user.id);

    const match = /^\/api\/story\/(job|video)\/([0-9a-f-]{36})$/.exec(url);
    if (req.method === "GET" && match) {
      const job = jobs.get(match[2]);
      if (!job || job.userId !== user.id) throw new UserError("Création introuvable. Le serveur a peut-être redémarré.", 404);
      if (match[1] === "video") return sendVideo(req, res, job);
      return json(res, 200, { status: job.status, progress: job.progress, error: job.error, seconds: job.seconds });
    }
    return json(res, 404, { error: "Route introuvable." });
  } catch (error) {
    if (!(error instanceof UserError)) throw error;
    return json(res, error.status, { error: error.message });
  }
}
