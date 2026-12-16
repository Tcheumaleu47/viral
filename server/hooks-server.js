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
    const head = `\\an5\\pos(${W / 2},${y})\\b1\\bord${Math.max(4, Math.round(big * 0.07))}\\fs${big}\\c${color}`;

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
}