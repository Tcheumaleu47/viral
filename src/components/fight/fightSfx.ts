// Bruitages fabriqués par le navigateur (aucun fichier son, donc aucun problème de droits).
import type { SfxKind } from "./fightEngine";

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();
function noise(ctx: BaseAudioContext) {
  let b = noiseCache.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseCache.set(ctx, b);
  }
  return b;
}

type Out = AudioNode;

function env(ctx: BaseAudioContext, out: Out, t: number, peak: number, attack: number, release: number) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
  g.connect(out);
  return g;
}

function noiseHit(ctx: BaseAudioContext, out: Out, t: number, dur: number, type: BiquadFilterType, f0: number, f1: number, peak: number, attack = 0.004) {
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const fl = ctx.createBiquadFilter();
  fl.type = type;
  fl.frequency.setValueAtTime(f0, t);
  fl.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  fl.Q.value = type === "bandpass" ? 1.2 : 0.7;
  src.connect(fl).connect(env(ctx, out, t, peak, attack, dur));
  src.start(t, Math.random());
  src.stop(t + dur + attack + 0.05);
}

function tone(ctx: BaseAudioContext, out: Out, t: number, dur: number, type: OscillatorType, f0: number, f1: number, peak: number, attack = 0.004) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  o.connect(env(ctx, out, t, peak, attack, dur));
  o.start(t);
  o.stop(t + dur + attack + 0.05);
}

export function playSfx(ctx: BaseAudioContext, out: Out, kind: SfxKind, t: number, dur = 0.5) {
  switch (kind) {
    case "punch":
      tone(ctx, out, t, 0.14, "sine", 150, 45, 0.9);
      noiseHit(ctx, out, t, 0.07, "bandpass", 1800, 600, 0.6);
      break;
    case "heavy":
      tone(ctx, out, t, 0.35, "sine", 110, 30, 1);
      noiseHit(ctx, out, t, 0.25, "lowpass", 2500, 200, 0.8);
      noiseHit(ctx, out, t, 0.05, "highpass", 4000, 3000, 0.4);
      break;
    case "whoosh":
      noiseHit(ctx, out, t, 0.28, "bandpass", 500, 2600, 0.45, 0.08);
      break;
    case "land":
      tone(ctx, out, t, 0.2, "sine", 90, 35, 0.8);
      noiseHit(ctx, out, t, 0.18, "lowpass", 900, 150, 0.5);
      break;
    case "block":
      tone(ctx, out, t, 0.12, "square", 1300, 900, 0.15);
      noiseHit(ctx, out, t, 0.06, "highpass", 3000, 2000, 0.4);
      break;
    case "laser": {
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      o.type = "sawtooth"; o2.type = "square";
      o.frequency.value = 220; o2.frequency.value = 331;
      lfo.frequency.value = 28; lg.gain.value = 40;
      lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
      const hp = ctx.createBiquadFilter(); hp.type = "bandpass"; hp.frequency.value = 1200; hp.Q.value = 0.8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.35, t + 0.05);
      g.gain.setValueAtTime(0.35, t + dur - 0.1);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(hp); o2.connect(hp); hp.connect(g).connect(out);
      [o, o2, lfo].forEach((x) => { x.start(t); x.stop(t + dur + 0.05); });
      break;
    }
    
    case "boom":
      tone(ctx, out, t, 0.9, "sine", 70, 25, 1);
      noiseHit(ctx, out, t, 1.1, "lowpass", 1600, 80, 0.9, 0.01);
      break;
    case "shot":
      noiseHit(ctx, out, t, 0.12, "lowpass", 6000, 500, 1);
      tone(ctx, out, t, 0.08, "sine", 200, 60, 0.6);
      break;
    case "slash":
      noiseHit(ctx, out, t, 0.18, "highpass", 2500, 6000, 0.45, 0.02);
      tone(ctx, out, t + 0.02, 0.25, "triangle", 2400, 1800, 0.08);
      break;
    case "charge":
      noiseHit(ctx, out, t, dur, "bandpass", 180, 2200, 0.22, dur * 0.85);
      tone(ctx, out, t, dur, "sawtooth", 55, 220, 0.07, dur * 0.85);
      tone(ctx, out, t, dur, "sine", 110, 440, 0.12, dur * 0.85);
      break;
    case "zap":
      tone(ctx, out, t, 0.12, "square", 1900, 260, 0.1);
      noiseHit(ctx, out, t, 0.1, "highpass", 5200, 2200, 0.35);
      break;
    case "rise":
      noiseHit(ctx, out, t, dur, "bandpass", 300, 3000, 0.25, dur * 0.8);
      tone(ctx, out, t, dur, "sine", 120, 480, 0.15, dur * 0.7);
      break;
  }
}