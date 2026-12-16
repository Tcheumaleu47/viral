// ----- Hook d'intro : un titre qui grossit à chaque beat du début de la musique -----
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
}