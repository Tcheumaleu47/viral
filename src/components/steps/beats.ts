// Détection du beat dans le navigateur : même calcul que server/beats.js
// pour que l'aperçu coupe les images exactement comme la vraie vidéo.

export interface Beat { bpm: number; period: number; beats: number[]; duration: number }

export const BEAT_RATE = 11025;
const HOP = 256;
const WIN = 1024;

export function findBeats(samples: Float32Array, rate = BEAT_RATE): Beat | null {
  const n = Math.floor((samples.length - WIN) / HOP);
  if (n < 100) return null;
  const fps = rate / HOP;

  // 1. Enveloppe d'attaques : hausse soudaine d'énergie (les aigus comptent plus, comme une caisse claire ou un charleston)
  const energy = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let e = 0;
    const o = i * HOP;
    for (let j = 1; j < WIN; j++) {
      const d = samples[o + j] - 0.9 * samples[o + j - 1];
      e += d * d;
    }
    energy[i] = Math.log(1e-10 + e);
  }
  const onset = new Float32Array(n);
  for (let i = 1; i < n; i++) onset[i] = Math.max(0, energy[i] - energy[i - 1]);
  const half = Math.round(fps * 0.25);
  const env = new Float32Array(n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += onset[i];
    if (i - 2 * half - 1 >= 0) sum -= onset[i - 2 * half - 1];
    const mean = sum / Math.min(i + 1, 2 * half + 1);
    env[i] = Math.max(0, onset[i] - mean);
  }

  // 2. Tempo : on cherche l'écart qui se répète le plus (entre 70 et 180 BPM, préférence autour de 120)
  let bestLag = 0;
  let bestScore = -1;
  const score = (lag: number) => {
    let r = 0;
    for (let i = 0; i + lag < n; i++) r += env[i] * env[i + lag];
    return r / (n - lag);
  };
  for (let lag = Math.floor((fps * 60) / 180); lag <= Math.ceil((fps * 60) / 70); lag++) {
    const bpm = (fps * 60) / lag;
    const weight = Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.9) ** 2);
    const s = (score(lag) + 0.5 * score(2 * lag)) * weight;
    if (s > bestScore) {
      bestScore = s;
      bestLag = lag;
    }
  }
  if (!bestLag || bestScore <= 0) return null;
  // Force du rythme : le tempo trouvé doit nettement ressortir des autres écarts
  let avg = 0, count = 0;
  for (let lag = Math.floor((fps * 60) / 180); lag <= Math.ceil((fps * 60) / 70); lag++, count++) avg += score(lag);
  const strength = score(bestLag) / (avg / count);
  if (strength < 3) return null; // pluie, vent, nappe… : pas de vrai beat
  // Écart affiné entre deux valeurs entières (interpolation)
  const a = score(bestLag - 1), b = score(bestLag), c = score(bestLag + 1);
  const shift = a - 2 * b + c !== 0 ? (0.5 * (a - c)) / (a - 2 * b + c) : 0;
  const period = bestLag + Math.max(-0.5, Math.min(0.5, shift));

  // 3. Suivi des temps (programmation dynamique) : chaque temps tombe sur une attaque
  //    tout en gardant un écart proche du tempo, même si la musique dérive un peu
  let mean = 0;
  for (let i = 0; i < n; i++) mean += env[i];
  mean /= n;
  let dev = 0;
  for (let i = 0; i < n; i++) dev += (env[i] - mean) ** 2;
  dev = Math.sqrt(dev / n) || 1;
  const total = new Float64Array(n);
  const back = new Int32Array(n).fill(-1);
  for (let t = 0; t < n; t++) {
    let best = -Infinity;
    for (let p = t - Math.round(2 * period); p <= t - Math.round(period / 2); p++) {
      if (p < 0) continue;
      const v = total[p] - 100 * Math.log((t - p) / period) ** 2;
      if (v > best) {
        best = v;
        back[t] = p;
      }
    }
    total[t] = env[t] / dev + (best > 0 ? best : 0);
    if (best <= 0) back[t] = -1;
  }
  let end = n - 1;
  for (let t = Math.max(0, n - Math.round(period)); t < n; t++) if (total[t] > total[end]) end = t;
  const frames: number[] = [];
  for (let t = end; t >= 0; t = back[t]) frames.unshift(t);
  if (frames.length < 4) return null;
  // Une attaque entre dans la fenêtre d'analyse à la fin de celle-ci
  const beats = frames.map((f) => (f * HOP + WIN - HOP / 2) / rate);
  return { bpm: Math.round(((fps * 60) / period) * 10) / 10, period: (period * HOP) / rate, beats, duration: samples.length / rate };
}

// Lit une musique (adresse) et trouve son beat
const cache = new Map<string, Promise<Beat | null>>();
export function analyzeMusic(url: string): Promise<Beat | null> {
  if (!cache.has(url)) {
    cache.set(
      url,
      (async () => {
        const data = await (await fetch(url)).arrayBuffer();
        const context = new AudioContext();
        const decoded = await context.decodeAudioData(data);
        context.close().catch(() => {});
        const seconds = Math.min(decoded.duration, 600);
        const offline = new OfflineAudioContext(1, Math.ceil(seconds * BEAT_RATE), BEAT_RATE);
        const source = offline.createBufferSource();
        source.buffer = decoded;
        source.connect(offline.destination);
        source.start();
        const rendered = await offline.startRendering();
        return findBeats(rendered.getChannelData(0));
      })().catch(() => null)
    );
  }
  return cache.get(url)!;
}

// Recale les coupes des plans sur les temps de la musique (la musique boucle : les temps aussi)
export function snapToBeats<T extends { seconds: number }>(shots: T[], beat: Beat, total: number): T[] {
  const grid: number[] = [];
  const halves: number[] = [];
  for (let loop = 0; loop * beat.duration < total + beat.period; loop++) {
    for (const [i, b] of beat.beats.entries()) {
      const t = b + loop * beat.duration;
      grid.push(t);
      const next = beat.beats[i + 1] !== undefined ? beat.beats[i + 1] + loop * beat.duration : t + beat.period;
      halves.push(t, (t + next) / 2);
    }
  }
  const nearest = (points: number[], t: number) => points.reduce((best, p) => (Math.abs(p - t) < Math.abs(best - t) ? p : best), points[0]);

  const out: T[] = [];
  let target = 0;
  let previous = 0;
  for (const [i, shot] of shots.entries()) {
    target += shot.seconds;
    const last = i === shots.length - 1;
    const cut = last ? total : nearest(shot.seconds < beat.period * 0.75 ? halves : grid, target);
    if (cut - previous < 0.12) continue;
    out.push({ ...shot, seconds: cut - previous });
    previous = cut;
  }
  if (out.length && previous < total) out[out.length - 1].seconds += total - previous;
  return out.length ? out : shots;
}