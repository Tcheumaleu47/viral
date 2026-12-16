import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { Format, MediaItem } from "../../types";
import type { ScriptMode } from "./shared";
import type { SubtitleSettings } from "./SubtitleStep";
import type { AudioSettings } from "./MusicStep";
import type { ImageSettings } from "./ImagesStep";
import { EDIT_DEFAULT, EditedImage, FILTERS } from "./ImagesStep";
import type { ScenePlan } from "./ScenesStep";
import { analyzeMusic, snapToBeats } from "./beats";
import type { Beat } from "./beats";
import { EXTRA_KEYFRAMES, PreviewCutouts, PreviewHooks, introTimeline } from "./PreviewExtras";

// Aperçu de la vidéo dans la page, avant de la générer.
// Il rejoue les mêmes règles que le serveur : scènes, mouvements, sous-titres, texte d'accroche, logo et sons.

type SceneName = "hook" | "develop" | "highlight" | "main";
interface Shot { image: number; start: number; end: number; motion: string; scene: SceneName }

const SCENE_COLORS: Record<SceneName, string> = { hook: "#ff5c8a", develop: "#ff7a3d", highlight: "#ffd400", main: "#35d6b0" };
const SCENE_NAMES: Record<SceneName, string> = { hook: "Accroche", develop: "Développement", highlight: "Mise en valeur", main: "Vidéo principale" };

// Même découpage que planClips() dans server/story.js
function buildShots(plan: ScenePlan, n: number, total: number, imageSeconds: number, period = 0): Shot[] {
  // Avec un beat, chaque durée devient un nombre de temps (même calcul que le serveur)
  const fit = (s: number) => (period ? period * Math.max(1, 2 ** Math.round(Math.log2(s / period))) : s);
  const fitScene = (s: number) => (period ? period * Math.max(1, Math.round(s / period)) : s);
  let order = Array.from({ length: n }, (_, i) => i);
  if (plan.shuffle) {
    let seed = 7;
    for (let i = order.length - 1; i > 0; i--) {
      seed = (seed * 9301 + 49297) % 233280;
      const j = Math.floor((seed / 233280) * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
  }
  const first = Math.trunc(plan.start) % n;
  order = [...order.slice(first), ...order.slice(0, first)];
  let k = 0;
  const next = () => order[k++ % n];
  const shots: Shot[] = [];
  let clock = 0;
  const push = (image: number, seconds: number, motion: string, scene: SceneName) => {
    shots.push({ image, start: clock, end: clock + seconds, motion, scene });
    clock += seconds;
  };
  const cut = (seconds: number, size: number, motions: string[], scene: SceneName) => {
    const length = fit(size);
    for (let t = 0, m = 0; t < seconds - 0.05; t += length, m++) push(next(), Math.min(length, seconds - t), motions[m % motions.length], scene);
  };

  let used = 0;
  for (const name of ["hook", "develop", "highlight"] as const) {
    const scene = plan[name];
    if (!scene.on) continue;
    const seconds = Math.min(fitScene(scene.seconds), Math.max(0, total - used - 1));
    if (seconds <= 0) continue;
    if (scene.style === "burst") cut(seconds, 0.4, ["punch"], name);
    else if (scene.style === "slideshow") cut(seconds, 0.9, ["zoomin", "zoomout"], name);
    else push(next(), seconds, "slowzoom", name);
    used += seconds;
  }

  const remain = Math.max(0.5, total - used);
  const speed = { slow: 1.4, normal: 1, fast: 0.7 }[plan.speed];
  if (plan.main === "cinematic") cut(remain, 2.5 * speed, ["zoomout"], "main");
  else if (plan.main === "rhythm2") {
    const moves = ["punchL", "punchR", "shake", "drop"];
    for (let t = 0, m = 0; t < remain - 0.05; m++) {
      const image = next();
      for (const motion of [moves[(2 * m) % 4], moves[(2 * m + 1) % 4]]) {
        if (t >= remain - 0.05) break;
        const seconds = Math.min(fit(0.5 * speed), remain - t);
        push(image, seconds, motion, "main");
        t += seconds;
      }
    }
  } else if (plan.main === "cinematic2") cut(remain, 3 * speed, ["kbIn", "kbPan", "kbOut", "kbRise"], "main");
  else if (plan.main === "fixed2") cut(remain, 1.5, ["settle"], "main");
  else if (plan.main === "rhythm") {
    const framings = [["wideL", "tightR"], ["wideR", "tightL"], ["wide", "tightC"]];
    for (let t = 0, m = 0; t < remain - 0.05; m++) {
      const image = next();
      for (const motion of framings[m % framings.length]) {
        if (t >= remain - 0.05) break;
        const seconds = Math.min(fit(0.7 * speed), remain - t);
        push(image, seconds, motion, "main");
        t += seconds;
      }
    }
  } else cut(remain, plan.main === "fixed" ? 1.5 : imageSeconds, ["none"], "main");
  if (plan.loop && shots.length) shots[shots.length - 1].image = order[0];
  return shots;
}

// Mouvement de caméra d'un plan : même calcul que le zoompan du serveur
function motionCss(shot: Shot, time: number, speed: ScenePlan["speed"]): string {
  const length = shot.end - shot.start;
  const t = Math.min(1, Math.max(0, (time - shot.start) / length));
  const s = { slow: 0.08, normal: 0.12, fast: 0.18 }[speed];
  const at = (zoom: number, x = 0.5, y = 0.5) => {
    const room = ((zoom - 1) / (2 * zoom)) * 100;
    return `scale(${zoom}) translate(${((0.5 - x) * 2 * room).toFixed(2)}%, ${((0.5 - y) * 2 * room).toFixed(2)}%)`;
  };
  const f = (time - shot.start) * 30;
  const e = (1 - Math.cos(Math.PI * t)) / 2;
  switch (shot.motion) {
    case "zoomin": return at(1 + s * t);
    case "zoomout": return at(1 + s - s * t);
    case "slowzoom": return at(1 + 0.2 * t);
    case "punch": return at(Math.max(1, 1.22 - 0.22 * (time - shot.start) * 6));
    case "panright": return at(1 + s, t);
    case "panleft": return at(1 + s, 1 - t);
    case "wide": return at(1.05);
    case "wideL": return at(1.25, 0);
    case "wideR": return at(1.25, 1);
    case "tightC": return at(1.6);
    case "tightL": return at(1.6, 0.2);
    case "tightR": return at(1.6, 0.8);
    case "punchL": return at(1.25 + 0.2 * Math.exp(-f / 3), 0.25);
    case "punchR": return at(1.25 + 0.2 * Math.exp(-f / 3), 0.75);
    case "shake": return `${at(1.5)} translate(${(-3 * Math.sin(f * 2.1) * Math.exp(-f / 6)).toFixed(2)}%, ${(-3 * Math.cos(f * 1.7) * Math.exp(-f / 6)).toFixed(2)}%)`;
    case "drop": return at(1 + 0.6 * t * t);
    case "kbIn": return at(1 + 0.18 * e, 0.3 + 0.3 * e, 0.3 + 0.25 * e);
    case "kbPan": return at(1.2, e);
    case "kbOut": return at(1.2 - 0.2 * e, 0.7 - 0.25 * e, 0.6 - 0.15 * e);
    case "kbRise": return at(1.15, 0.5, 1 - e);
    case "settle": return at(1 + 0.08 * Math.exp(-f / 4) + 0.015 * t);
    default: return "none";
  }
}

// Sous-titres : chaque phrase prend un temps proportionnel à sa longueur
interface Word { text: string; start: number; end: number; flags: number; group: number; index: number }
function buildWords(script: string, marks: number[], style: SubtitleSettings["style"], duration: number): Word[] {
  const sentences = script.split(/(?<=[.!?…])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
  const chars = sentences.reduce((sum, s) => sum + s.length, 0) || 1;
  const words: Word[] = [];
  let clock = 0;
  let index = 0;
  let group = 0;
  for (const sentence of sentences) {
    const parts = sentence.split(/\s+/).filter(Boolean);
    const span = (sentence.length / chars) * duration;
    const size = style === "word" ? 1 : style === "capcut" ? 3 : style === "karaoke" ? 6 : 8;
    parts.forEach((text, i) => {
      if (i % size === 0) group++;
      words.push({ text, start: clock + (i / parts.length) * span, end: clock + ((i + 1) / parts.length) * span, flags: marks[index] ?? 0, group, index: index++ });
    });
    clock += span;
  }
  return words;
}

function markCss(flags: number): CSSProperties {
  const lines = [flags & 4 ? "underline" : "", flags & 8 ? "line-through" : ""].filter(Boolean).join(" ");
  return { ...(flags & 1 ? { fontWeight: 900 } : {}), ...(flags & 2 ? { fontStyle: "italic" } : {}), ...(lines ? { textDecoration: lines } : {}) };
}

function boxBackground(hex: string, opacity: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${opacity / 100})`;
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

const KEYFRAMES = `
@keyframes vp-pop { 0% { transform: scale(0.55) } 60% { transform: scale(1.1) } 100% { transform: scale(1) } }
@keyframes vp-bounce { 0% { transform: scale(1) } 35% { transform: scale(1.22) } 70% { transform: scale(0.92) } 100% { transform: scale(1) } }
@keyframes vp-slide { from { transform: translateY(14px); opacity: 0 } to { transform: none; opacity: 1 } }
@keyframes vp-fade { from { opacity: 0 } to { opacity: 1 } }
@keyframes vp-shake { 0% { transform: rotate(5deg) } 25% { transform: rotate(-5deg) } 50% { transform: rotate(3deg) } 100% { transform: none } }
@keyframes vp-zoom { from { transform: scale(1.65); opacity: 0 } to { transform: none; opacity: 1 } }
@keyframes vp-flash { from { opacity: 0.9 } to { opacity: 0 } }
@keyframes vp-dark { from { opacity: 1 } to { opacity: 0 } }
`;

interface VideoPreviewProps {
  script: string;
  mode: ScriptMode;
  voiceURI: string;
  rate: number;
  format: Format;
  media: MediaItem[];
  subs: SubtitleSettings;
  audio: AudioSettings;
  imgs: ImageSettings;
  plan: ScenePlan;
}

function VideoPreview({ script, mode, voiceURI, rate, format, media, subs, audio, imgs, plan }: VideoPreviewProps) {
  const narrated = mode !== "none" && script.trim().length > 0;
  const voice = voiceURI.startsWith("local:") ? voiceURI.slice(6) : "morphee";
  const images = media.filter((m) => m.kind === "image");
  const used = images.slice(0, Math.max(1, Math.min(imgs.count, images.length)));
  const slots = Array.from({ length: imgs.count }, (_, i) => used[i % Math.max(1, used.length)]).filter(Boolean);

  const [state, setState] = useState<"idle" | "loading" | "ready">("idle");
  const [error, setError] = useState("");
  const [voiceUrl, setVoiceUrl] = useState("");
  const [voiceKey, setVoiceKey] = useState("");
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const voiceAudio = useRef<HTMLAudioElement>(null);
  const musicAudio = useRef<HTMLAudioElement>(null);
  const startedAt = useRef(0);
  const voiceTimer = useRef(0); // la voix démarre après le hook d'intro

  const [beat, setBeat] = useState<Beat | null>(null);

  // La voix est refaite seulement si le texte, la voix ou la vitesse changent
  const key = `${voice}|${rate}|${script.trim()}`;
  const stale = narrated && state === "ready" && key !== voiceKey;

  // Hook d'intro : la voix peut commencer après lui
  const intro = introTimeline(subs, script, beat);
  const hookDelay = intro && intro.voiceAfter && narrated ? intro.end : 0;
  const total = narrated ? hookDelay + duration + 0.8 : Math.max(5, imgs.count * imgs.seconds, intro ? intro.end + 1 : 0);
  const imageSeconds = imgs.timing === "manual" ? imgs.seconds : Math.min(20, Math.max(0.3, total / Math.max(1, slots.length)));
  const shots = useMemo(() => {
    if (!slots.length) return [];
    const synced = plan.beatSync && beat && beat.beats.length > 4 ? beat : null;
    const raw = buildShots(plan, slots.length, total, imageSeconds, synced ? synced.period : 0);
    if (!plan.beatSync || !beat || beat.beats.length <= 4) return raw;
    // Coupes recalées sur le beat (même calcul que le serveur)
    let at = 0;
    return snapToBeats(raw.map((s) => ({ ...s, seconds: s.end - s.start })), beat, total).map((s) => {
      const shot = { ...s, start: at, end: at + s.seconds };
      at += s.seconds;
      return shot;
    });
  }, [plan, slots.length, total, imageSeconds, beat]);
  const words = useMemo(
    () =>
      (narrated ? buildWords(subs.uppercase ? script.toLocaleUpperCase("fr-FR") : script, subs.marks, subs.style === "none" ? "classic" : subs.style, duration) : []).map((w) => ({
        ...w,
        start: w.start + hookDelay,
        end: w.end + hookDelay,
      })),
    [narrated, subs.style, subs.uppercase, subs.marks, script, duration, hookDelay]
  );

  const [logoUrl, setLogoUrl] = useState("");
  useEffect(() => {
    if (!imgs.logo) return setLogoUrl("");
    const url = URL.createObjectURL(imgs.logo);
    setLogoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [imgs.logo]);

  const [musicUrl, setMusicUrl] = useState("");
  useEffect(() => {
    if (audio.sound === "file" && audio.file) {
      const url = URL.createObjectURL(audio.file);
      setMusicUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    setMusicUrl((audio.sound === "site" || audio.sound === "ambiance") && audio.track ? `/api/story/music/${encodeURIComponent(audio.track)}` : "");
  }, [audio.sound, audio.file, audio.track]);

  useEffect(() => () => { if (voiceUrl) URL.revokeObjectURL(voiceUrl); }, [voiceUrl]);

  // Beat de la musique, pour couper les images comme dans la vraie vidéo
  useEffect(() => {
    setBeat(null);
    if (!musicUrl || !(plan.beatSync || subs.introHook?.on)) return;
    let cancelled = false;
    analyzeMusic(musicUrl).then((found) => {
      if (!cancelled) setBeat(found);
    });
    return () => {
      cancelled = true;
    };
  }, [musicUrl, plan.beatSync, subs.introHook?.on]);

  async function prepare() {
    setError("");
    if (!narrated || key === voiceKey) {
      setState("ready");
      return play(0);
    }
    setState("loading");
    try {
      const response = await fetch("/api/voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ voice, input: script.trim().slice(0, 4000), speed: rate }),
      });
      if (!response.ok) throw new Error("Impossible de préparer la voix. Le serveur est-il lancé ?");
      const url = URL.createObjectURL(await response.blob());
      const seconds = await new Promise<number>((resolve, reject) => {
        const probe = new Audio(url);
        probe.onloadedmetadata = () => resolve(probe.duration);
        probe.onerror = () => reject(new Error("Voix illisible."));
      });
      setVoiceUrl(url);
      setVoiceKey(key);
      setDuration(seconds);
      setState("ready");
      window.setTimeout(() => play(0), 50);
    } catch (e) {
      setState("idle");
      setError(e instanceof Error ? e.message : "Aperçu impossible.");
    }
  }

  function play(from = time) {
    const at = from >= total - 0.05 ? 0 : from;
    startedAt.current = performance.now() - at * 1000;
    if (voiceAudio.current && narrated) {
      voiceAudio.current.volume = Math.min(1, audio.voiceVolume / 100);
      const v = voiceAudio.current;
      window.clearTimeout(voiceTimer.current);
      if (at >= hookDelay) {
        v.currentTime = Math.min(at - hookDelay, duration);
        v.play().catch(() => {});
      } else {
        v.pause();
        v.currentTime = 0;
        voiceTimer.current = window.setTimeout(() => v.play().catch(() => {}), (hookDelay - at) * 1000);
      }
    }
    if (musicAudio.current && musicUrl) {
      musicAudio.current.volume = Math.min(1, audio.musicVolume / 100);
      musicAudio.current.currentTime = at;
      musicAudio.current.play().catch(() => {});
    }
    setTime(at);
    setPlaying(true);
  }

  function pause() {
    window.clearTimeout(voiceTimer.current);
    voiceAudio.current?.pause();
    musicAudio.current?.pause();
    setPlaying(false);
  }

  function seek(to: number) {
    setTime(to);
    if (playing) play(to);
    else startedAt.current = performance.now() - to * 1000;
  }

  // Horloge de l'aperçu
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      const now = (performance.now() - startedAt.current) / 1000;
      if (now >= total) {
        setTime(total);
        pause();
        return;
      }
      setTime(now);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  });

  // On coupe le son si on quitte l'étape
  useEffect(() => () => {
    voiceAudio.current?.pause();
    musicAudio.current?.pause();
  }, []);

  const vertical = format === "9:16";
  const filter = FILTERS.find((f) => f.id === imgs.filter) ?? FILTERS[0];
  const shot = shots.find((s) => time >= s.start && time < s.end) ?? shots[shots.length - 1];
  const item = shot ? slots[shot.image % slots.length] : undefined;
  const edit = item ? imgs.edits[item.id] ?? EDIT_DEFAULT : EDIT_DEFAULT;
  const subsHidden = subs.style === "none" || (intro !== null && !intro.subtitles && time < intro.end);
  const current = subsHidden ? null : words.find((w) => time >= w.start && time < w.end) ?? null;
  const groupWords = current ? words.filter((w) => w.group === current.group) : [];
  const hookOn = plan.hook.on && plan.hookText.trim() && time < plan.hook.seconds;
  const outro = plan.outro ? Math.max(0, Math.min(1, (time - (total - 0.8)) / 0.8)) : 0;
  const fontBase = (subs.style === "word" ? 30 : vertical ? 18 : 24) * (subs.size / 100);
  const fontSize = `${((fontBase / (vertical ? 300 : 560)) * 100).toFixed(2)}cqw`;
  const showTransition = shot && plan.transition !== "cut" && shot.end - shot.start >= 0.3 && time - shot.start < 0.3;

  return (
    <section className="wizard-card">
      <style>{KEYFRAMES + EXTRA_KEYFRAMES}</style>
      <header className="wizard-card-head">
        <span className="wizard-num">▶</span>
        <div>
          <h2>Aperçu de ta vidéo</h2>
          <p>Regarde à quoi elle ressemble avant de la générer. Si quelque chose ne va pas, clique sur « Modifier » dans le récapitulatif.</p>
        </div>
      </header>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 20, alignItems: "start" }}>
        <div style={{ ...frame, width: vertical ? 300 : "100%", aspectRatio: vertical ? "9 / 16" : "16 / 9" }}>
          {item && (
            <div key={`img${shot?.start}`} style={{ position: "absolute", inset: 0, transform: shot ? motionCss(shot, time, plan.speed) : undefined }}>
              <EditedImage url={item.url} edit={edit} filterCss={filter.css} />
            </div>
          )}
          {!item && <span style={{ margin: "auto", color: "#8a8da5", fontSize: 13 }}>Ajoute des images pour voir l'aperçu</span>}
          {filter.vignette && <span style={vignette} />}
          {shot?.motion.startsWith("kb") && (
            <>
              <span style={{ position: "absolute", left: 0, right: 0, top: 0, height: "8%", background: "#000" }} />
              <span style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "8%", background: "#000" }} />
            </>
          )}
          {shot && (shot.motion === "settle" || shot.motion === "drop" || (shot.motion.startsWith("kb") && plan.transition === "cut")) && time - shot.start < 0.3 && (
            <span key={`x${shot.start}`} style={{ position: "absolute", inset: 0, background: shot.motion.startsWith("kb") ? "#000" : "#fff", animation: `${shot.motion.startsWith("kb") ? "vp-dark 0.3s" : "vp-flash 0.1s"} ease-out forwards` }} />
          )}
          {showTransition && (
            <span key={`t${shot?.start}`} style={{ position: "absolute", inset: 0, background: plan.transition === "flash" ? "#fff" : "#000", animation: `${plan.transition === "flash" ? "vp-flash 0.12s" : "vp-dark 0.25s"} ease-out forwards` }} />
          )}
          <PreviewCutouts time={time} total={total} imgs={imgs} vertical={vertical} />
          {hookOn && <span style={{ ...hook, fontSize: `calc(${fontSize} * 1.6)` }}>{plan.hookText.replace(/\p{Extended_Pictographic}|\uFE0F/gu, "").toLocaleUpperCase("fr-FR")}</span>}
          {current && (
            <span
              key={`sub${current.group}`}
              style={{
                ...caption,
                fontFamily: `"${subs.font}", sans-serif`,
                fontSize,
                color: subs.color,
                fontWeight: subs.style === "capcut" || subs.style === "word" ? 800 : 600,
                animation: subs.anim === "none" ? undefined : `vp-${subs.anim} 0.35s ease-out`,
                ...(subs.box ? { background: boxBackground(subs.boxColor, subs.boxOpacity), padding: "0.2em 0.45em", borderRadius: 8, textShadow: "none" } : {}),
                // Alignement et hauteur choisis à l'étape Sous-titres
                textAlign: subs.align ?? "center",
                ...(subs.align === "left" ? { marginLeft: 0 } : subs.align === "right" ? { marginRight: 0 } : {}),
                ...(subs.place === "top" ? { top: "16%", bottom: "auto" } : subs.place === "middle" ? { top: "50%", bottom: "auto", translate: "0 -50%" } : {}),
              }}
            >
              {groupWords.map((w, i) => (
                <span key={i}>
                  <span style={{ ...markCss(w.flags), ...((subs.style === "capcut" || subs.style === "karaoke") && w === current ? { color: subs.highlight } : {}) }}>{w.text}</span>
                  {w.flags & 16 ? <br /> : " "}
                </span>
              ))}
            </span>
          )}
          {logoUrl && <img src={logoUrl} alt="" style={{ ...logo, ...logoSpot(imgs.logoPlace) }} />}
          <PreviewHooks time={time} words={words} subs={subs} intro={intro} vertical={vertical} />
          {outro > 0 && <span style={{ position: "absolute", inset: 0, background: "#000", opacity: outro }} />}
          {state !== "ready" && (
            <button style={bigPlay} onClick={prepare} disabled={state === "loading" || !slots.length}>
              {state === "loading" ? "⏳ Préparation de la voix…" : "▶ Voir l'aperçu"}
            </button>
          )}
        </div>

        <div>
          {stale && (
            <p style={{ ...note, color: "#ffd29a" }}>
              Ton texte, ta voix ou la vitesse ont changé. <button style={link} onClick={() => { pause(); setState("idle"); }}>Refaire l'aperçu</button>
            </p>
          )}
          {error && <p style={{ ...note, color: "#ff9a9a" }}>{error}</p>}
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button style={control} disabled={state !== "ready"} onClick={() => (playing ? pause() : play())}>{playing ? "⏸" : "▶"}</button>
            <button style={control} disabled={state !== "ready"} onClick={() => play(0)} aria-label="Recommencer">⟲</button>
            <span style={{ color: "#d8dbf0", fontVariantNumeric: "tabular-nums", fontSize: 14 }}>
              {clock(time)} / {clock(total)}
            </span>
          </div>
          <input type="range" min={0} max={total} step={0.05} value={Math.min(time, total)} disabled={state !== "ready"} onChange={(e) => seek(Number(e.target.value))} style={{ width: "100%", marginTop: 12 }} />

          {/* Frise des scènes avec la tête de lecture */}
          <div style={{ position: "relative", display: "flex", height: 26, marginTop: 8, overflow: "hidden", borderRadius: 8 }}>
            {(["hook", "develop", "highlight", "main"] as SceneName[]).map((name) => {
              const part = shots.filter((s) => s.scene === name);
              if (!part.length) return null;
              const length = part[part.length - 1].end - part[0].start;
              return (
                <span key={name} title={SCENE_NAMES[name]} style={{ flex: length, background: SCENE_COLORS[name], color: "#0b0d18", fontSize: 11, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", whiteSpace: "nowrap", borderRight: "2px solid #0b0d18" }}>
                  {SCENE_NAMES[name]}
                </span>
              );
            })}
            <span style={{ position: "absolute", top: 0, bottom: 0, left: `${(Math.min(time, total) / total) * 100}%`, width: 3, background: "#fff", boxShadow: "0 0 6px #000" }} />
          </div>

          <ul style={{ margin: "16px 0 0", padding: 0, listStyle: "none", display: "grid", gap: 6, color: "#a5a8c0", fontSize: 13 }}>
            <li>🎬 {shots.length} plans · {slots.length} images</li>
            <li>🗣️ {narrated ? `Voix « ${voice} » · vitesse ${rate}` : "Sans voix"}</li>
            <li>💬 {narrated && subs.style !== "none" ? "Sous-titres activés" : "Sans sous-titres"}</li>
            <li>🎵 {musicUrl ? `Musique à ${audio.musicVolume} %` : "Sans musique"}</li>
            {intro && (
              <li>
                🎬 Hook d'intro : {intro.beats.length} temps · {intro.end.toFixed(1)} s
                {intro.approx ? " (dans la vidéo, le serveur trouve le vrai démarrage de la musique)" : ""}
              </li>
            )}
            {(subs.hooks?.length ?? 0) > 0 && <li>🪝 {subs.hooks.length} effet(s) d'accroche</li>}
            {(imgs.cutouts?.length ?? 0) > 0 && <li>🧍 {imgs.cutouts.length} image(s) indépendante(s)</li>}
            {plan.beatSync && musicUrl && <li>🥁 {beat ? `Tempo ${Math.round(beat.bpm)} BPM · images coupées sur le beat` : "Analyse du beat… (ou pas de beat dans ce son)"}</li>}
          </ul>
          <p style={note}>L'aperçu est très proche du résultat final. Les sous-titres de la vraie vidéo suivent exactement la voix.</p>
        </div>
      </div>

      {narrated && voiceUrl && <audio ref={voiceAudio} src={voiceUrl} preload="auto" />}
      {musicUrl && <audio ref={musicAudio} src={musicUrl} preload="auto" loop />}
    </section>
  );
}

function logoSpot(place: ImageSettings["logoPlace"]): CSSProperties {
  const [v, h] = place.split("-");
  return { [v]: "6%", [h]: "4%" } as CSSProperties;
}

const frame: CSSProperties = {
  position: "relative", display: "flex", margin: "0 auto", maxWidth: "100%", overflow: "hidden", containerType: "inline-size",
  background: "#000", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 16,
};
const vignette: CSSProperties = { position: "absolute", inset: 0, boxShadow: "inset 0 0 70px 20px rgba(0,0,0,0.75)", pointerEvents: "none" };
const caption: CSSProperties = {
  position: "absolute", left: "6%", right: "6%", bottom: "22%", width: "fit-content", maxWidth: "88%", margin: "0 auto", textAlign: "center",
  lineHeight: 1.25, textShadow: "0 0 4px #000, 0 2px 8px rgba(0,0,0,0.9)",
};
const hook: CSSProperties = {
  position: "absolute", left: "5%", right: "5%", top: "26%", textAlign: "center", color: "#ffd400", fontWeight: 900, lineHeight: 1.1,
  textShadow: "0 0 6px #000, 0 0 12px #000, 0 3px 10px rgba(0,0,0,0.9)", animation: "vp-fade 0.15s ease-out",
};
const logo: CSSProperties = { position: "absolute", height: "12%", maxWidth: "40%", objectFit: "contain" };
const bigPlay: CSSProperties = {
  position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)", padding: "14px 22px", font: "inherit", fontWeight: 800,
  color: "#fff", cursor: "pointer", background: "linear-gradient(135deg, #7c5cf5, #5b7bf0)", border: "none", borderRadius: 999,
  boxShadow: "0 8px 30px rgba(0,0,0,0.5)", whiteSpace: "nowrap",
};
const control: CSSProperties = {
  width: 44, height: 44, font: "inherit", fontSize: 18, color: "#fff", cursor: "pointer",
  background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.15)", borderRadius: 12,
};
const note: CSSProperties = { margin: "12px 0 0", color: "#8a8da5", fontSize: 12.5 };
const link: CSSProperties = { padding: 0, background: "none", border: "none", color: "#a996ff", font: "inherit", textDecoration: "underline", cursor: "pointer" };

export default VideoPreview;