import { Component, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import VectorStudio from "../steps/vector/VectorStudio";
import { ASSETS } from "../steps/vector/vectorAssets";
import { applyPreset, ease, esc, newAnim, newAssetObject, newObject, renderSvg, sizeOf, uid, type VectorAnim } from "../steps/vector/vectorEngine";
import { VOICES } from "../steps/voices";
import "./anim2d.css";

// Projet « Animation vectorielle 2D » : la narration est découpée en scènes,
// chaque scène est un dessin animé dans le studio vectoriel, avec caméra, transitions,
// vraie voix (locale ou ElevenLabs), musique et lèvres synchronisées, puis on exporte le film.

type Format = "9:16" | "16:9";
type Starter = "empty" | "walk" | "hello" | "talk";
type Camera = "fixed" | "zoomIn" | "zoomOut" | "panLeft" | "panRight" | "shake";
type Transition = "cut" | "fade" | "slide" | "zoom" | "wipe" | "flash";

interface Scene {
  id: string;
  text: string;
  duration: number;
  anim: VectorAnim;
  camera?: Camera;
  transition?: Transition; // pour entrer dans cette scène
  speaker?: string; // "auto" = 1er personnage, "none", ou l'id d'un objet
}

interface Project {
  title: string;
  format: Format;
  narration: string;
  scenes: Scene[];
  captions: boolean;
  voice: string; // "browser", id d'une voix locale ou "el:…"
  rate: number;
  fitVoice: boolean; // la durée des scènes suit la voix
  lipSync: boolean;
  musicName: string;
  musicVolume: number;
  paper: string;
  starter: Starter;
}

const DEFAULT: Project = {
  title: "Mon animation",
  format: "9:16",
  narration: "",
  scenes: [],
  captions: true,
  voice: "browser",
  rate: 1,
  fitVoice: true,
  lipSync: true,
  musicName: "",
  musicVolume: 0.25,
  paper: "#fdf8ee",
  starter: "talk",
};

const PAPERS = ["#fdf8ee", "#ffffff", "#e8f6ff", "#fff0f5", "#eafaf1", "#1b1d2b"];
const STARTERS: { id: Starter; label: string }[] = [
  { id: "empty", label: "Scène vide" },
  { id: "talk", label: "🗣️ Un personnage raconte" },
  { id: "walk", label: "🚶 Un personnage arrive" },
  { id: "hello", label: "👋 Un personnage salue" },
];
const CAMERAS: { id: Camera; label: string }[] = [
  { id: "fixed", label: "Fixe" },
  { id: "zoomIn", label: "🔍 Zoom avant" },
  { id: "zoomOut", label: "🔭 Zoom arrière" },
  { id: "panLeft", label: "⬅️ Travelling gauche" },
  { id: "panRight", label: "➡️ Travelling droite" },
  { id: "shake", label: "📳 Secousse" },
];
const TRANSITIONS: { id: Transition; label: string }[] = [
  { id: "cut", label: "Coupe" },
  { id: "fade", label: "🌫️ Fondu" },
  { id: "slide", label: "➡️ Glissement" },
  { id: "zoom", label: "🔍 Zoom" },
  { id: "wipe", label: "▌ Volet" },
  { id: "flash", label: "⚡ Flash" },
];

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
// Durée de lecture d'une phrase (environ 2,5 mots par seconde)
const readTime = (s: string) => Math.min(15, Math.max(2, Math.round((words(s) / 2.5 + 0.6) * 2) / 2));

function load(key: string): Project {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const p: Project = { ...DEFAULT, ...JSON.parse(raw) };
      // Réparation des projets sauvegardés par une ancienne version
      if (typeof p.voice !== "string") p.voice = "browser";
      if (typeof p.rate !== "number" || !Number.isFinite(p.rate)) p.rate = 1;
      if (!Array.isArray(p.scenes)) p.scenes = [];
      p.scenes = p.scenes.filter((s) => s && s.anim && Array.isArray(s.anim.objects));
      if (!STARTERS.some((s) => s.id === p.starter)) p.starter = "talk";
      if (typeof p.musicName !== "string") p.musicName = "";
      if (typeof p.musicVolume !== "number") p.musicVolume = 0.25;
      return p;
    }
  } catch {
    /* projet illisible : on repart de zéro */
  }
  return DEFAULT;
}

// ---------- Fichiers (voix générées, musique) gardés dans le navigateur ----------
function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("viral-anim2d", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("fichiers");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function store<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction("fichiers", mode);
    const req = work(tx.objectStore("fichiers"));
    tx.oncomplete = () => { d.close(); resolve(req ? req.result : undefined); };
    tx.onerror = () => reject(tx.error);
  });
}
const putBlob = (id: string, b: Blob) => store("readwrite", (s) => { s.put(b, id); });
const getBlob = (id: string) => store<Blob | undefined>("readonly", (s) => s.get(id));
const delBlob = (id: string) => store("readwrite", (s) => { s.delete(id); });

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
const clipKey = (voice: string, rate: number, text: string) => `voix-${hash(`${voice}|${rate}|${text.trim()}`)}`;

let sharedCtx: AudioContext | null = null;
const audioCtx = () => (sharedCtx ??= new AudioContext());

// ---------- Nouvelles scènes ----------
function starterAnim(p: Project, index: number, duration: number): VectorAnim {
  const { W, H } = sizeOf(p.format);
  const a = { ...newAnim(`Scène ${index + 1}`), duration, bg: p.paper };
  const S = Math.min(W, H);
  const ground = { ...newObject("line", W / 2, H * 0.7, W * 0.9, 0, "#3a3550"), name: "Sol", strokeW: 6 };
  if (p.starter === "empty") return { ...a, objects: [ground] };
  let person = { ...newObject("person", W / 2, H * 0.7 - S * 0.3, S * 0.3, S * 0.6, "#4caf50"), name: "Personnage" };
  if (p.starter === "walk") person = applyPreset(person, "walkIn", 0, W, H, duration);
  if (p.starter === "hello") person = applyPreset(person, "hello", 0, W, H, duration);
  return { ...a, objects: [ground, person] };
}

// ---------- Rendu du film ----------
const inner = (svg: string) => svg.slice(svg.indexOf(">") + 1, svg.lastIndexOf("</svg>"));

function cameraTransform(cam: Camera | undefined, local: number, duration: number, W: number, H: number) {
  const u = ease("inOut", duration > 0 ? local / duration : 0);
  const around = (s: number, dx = 0, dy = 0) => `translate(${(W / 2 + dx).toFixed(1)} ${(H / 2 + dy).toFixed(1)}) scale(${s.toFixed(4)}) translate(${-W / 2} ${-H / 2})`;
  switch (cam) {
    case "zoomIn": return around(1 + 0.2 * u);
    case "zoomOut": return around(1.2 - 0.2 * u);
    case "panLeft": return around(1.15, W * 0.06 * (1 - 2 * u));
    case "panRight": return around(1.15, -W * 0.06 * (1 - 2 * u));
    case "shake": {
      const k = Math.max(0, 1 - local / 0.7);
      return around(1.05, Math.sin(local * 55) * 14 * k, Math.cos(local * 47) * 10 * k);
    }
    default: return "";
  }
}

// Le personnage qui parle bouge la bouche pendant la voix
function withTalk(sc: Scene, local: number, talkUntil: number): VectorAnim {
  if (talkUntil <= 0 || sc.speaker === "none") return sc.anim;
  const persons = sc.anim.objects.filter((o) => o.kind === "person");
  const who = sc.speaker && sc.speaker !== "auto" ? sc.speaker : persons[0]?.id;
  if (!who) return sc.anim;
  return {
    ...sc.anim,
    objects: sc.anim.objects.map((o) =>
      o.id === who && !o.tracks.talk?.length ? { ...o, base: { ...o.base, talk: local < talkUntil ? local * 3.5 : 0 } } : o,
    ),
  };
}

function captionSvg(text: string, W: number, H: number) {
  const size = Math.round(Math.min(W, H) * 0.05);
  const max = W > H ? 46 : 26;
  const lines: string[] = [];
  let cur = "";
  for (const w of text.trim().split(/\s+/)) {
    if ((cur + " " + w).trim().length > max && cur) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur);
  if (!lines.length) return "";
  const shown = lines.slice(0, 3);
  const lh = size * 1.25;
  const boxH = shown.length * lh + size * 0.8;
  const boxW = Math.min(W * 0.92, Math.max(...shown.map((l) => l.length)) * size * 0.56 + size * 1.4);
  const y0 = H * 0.93 - boxH;
  return `<g><rect x="${(W - boxW) / 2}" y="${y0}" width="${boxW}" height="${boxH}" rx="${size * 0.4}" fill="#000" fill-opacity="0.62"/>${shown
    .map((l, i) => `<text x="${W / 2}" y="${y0 + size * 0.4 + lh * (i + 0.5)}" text-anchor="middle" dominant-baseline="central" font-family="Arial, sans-serif" font-weight="800" font-size="${size}" fill="#fff">${esc(l)}</text>`)
    .join("")}</g>`;
}

function filmFrame(p: Project, t: number, talkFor: (sc: Scene) => number) {
  const { W, H } = sizeOf(p.format);
  const scene = (sc: Scene, local: number) => {
    const anim = p.lipSync ? withTalk(sc, local, talkFor(sc)) : sc.anim;
    const bg = anim.bg === "none" ? `<rect width="${W}" height="${H}" fill="#ffffff"/>` : "";
    return `<g transform="${cameraTransform(sc.camera, local, sc.duration, W, H)}">${bg}${inner(renderSvg(anim, local, W, H))}</g>`;
  };
  let start = 0;
  for (let i = 0; i < p.scenes.length; i++) {
    const sc = p.scenes[i];
    if (t < start + sc.duration || i === p.scenes.length - 1) {
      const local = Math.min(sc.duration, Math.max(0, t - start));
      const td = Math.min(0.5, sc.duration / 3);
      let body = scene(sc, local);
      const tr = sc.transition ?? "cut";
      if (i > 0 && tr !== "cut" && local < td) {
        const prev = p.scenes[i - 1];
        const A = scene(prev, prev.duration);
        const q = ease("inOut", local / td);
        const mid = (s: number) => `translate(${W / 2} ${H / 2}) scale(${s.toFixed(4)}) translate(${-W / 2} ${-H / 2})`;
        if (tr === "fade") body = `${A}<g opacity="${q.toFixed(3)}">${body}</g>`;
        if (tr === "slide") body = `<g transform="translate(${(-W * q).toFixed(1)} 0)">${A}</g><g transform="translate(${(W * (1 - q)).toFixed(1)} 0)">${body}</g>`;
        if (tr === "zoom") body = `<g opacity="${(1 - q).toFixed(3)}" transform="${mid(1 + 0.6 * q)}">${A}</g><g opacity="${q.toFixed(3)}" transform="${mid(0.85 + 0.15 * q)}">${body}</g>`;
        if (tr === "wipe") body = `${A}<defs><clipPath id="wipe-${sc.id}"><rect width="${(W * q).toFixed(1)}" height="${H}"/></clipPath></defs><g clip-path="url(#wipe-${sc.id})">${body}</g><rect x="${(W * q - 6).toFixed(1)}" width="12" height="${H}" fill="#ffd23f"/>`;
        if (tr === "flash") body = `${q < 0.5 ? A : body}<rect width="${W}" height="${H}" fill="#fff" opacity="${(1 - Math.abs(2 * q - 1)).toFixed(3)}"/>`;
      }
      const caption = p.captions ? captionSvg(sc.text, W, H) : "";
      return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" height="100%">${body}${caption}</svg>`, scene: sc, index: i, local };
    }
    start += sc.duration;
  }
  return { svg: renderSvg(newAnim(), 0, W, H), scene: null, index: -1, local: 0 };
}

function SceneThumb({ anim, W, H }: { anim: VectorAnim; W: number; H: number }) {
  return <div className="a2-thumb" style={{ aspectRatio: `${W} / ${H}` }} dangerouslySetInnerHTML={{ __html: renderSvg(anim, anim.duration * 0.75, W, H) }} />;
}

interface Clip { buffer: AudioBuffer; duration: number }
interface Props { storageKey: string; onBack: () => void }

function Anim2DStudio({ storageKey, onBack }: Props) {
  const [p, setP] = useState<Project>(() => load(storageKey));
  const [editing, setEditing] = useState<string | null>(null);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [exporting, setExporting] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const [clips, setClips] = useState<Record<string, Clip>>({});
  const [voicing, setVoicing] = useState<string | null>(null);
  const [eleven, setEleven] = useState<{ id: string; name: string }[]>([]);
  const [music, setMusic] = useState<AudioBuffer | null>(null);
  const [addOpen, setAddOpen] = useState<string | null>(null); // scène où l'on ajoute un dessin
  const spoken = useRef<string | null>(null);
  const sources = useRef<AudioScheduledSourceNode[]>([]);
  const clock = useRef<{ ctx0: number; t0: number } | null>(null);
  const { W, H } = sizeOf(p.format);
  const total = p.scenes.reduce((n, s) => n + s.duration, 0);
  const serverVoice = p.voice !== "browser";
  const musicKey = `musique-${storageKey}`;

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(p));
    } catch {
      setNotice("⚠️ Le navigateur n'a plus de place pour sauvegarder ce projet.");
    }
  }, [p, storageKey]);

  const set = (part: Partial<Project>) => setP((cur) => ({ ...cur, ...part }));
  const setScene = (id: string, part: Partial<Scene>) => setP((cur) => ({ ...cur, scenes: cur.scenes.map((s) => (s.id === id ? { ...s, ...part } : s)) }));

  // Voix ElevenLabs disponibles
  useEffect(() => {
    let off = false;
    fetch("/api/eleven/voices")
      .then((r) => r.json())
      .then((d: { enabled?: boolean; voices?: { id: string; name: string }[] }) => !off && d.enabled && setEleven(d.voices ?? []))
      .catch(() => {});
    return () => { off = true; };
  }, []);

  // Musique gardée dans le navigateur
  useEffect(() => {
    if (!p.musicName) return;
    getBlob(musicKey)
      .then(async (b) => b && setMusic(await audioCtx().decodeAudioData(await b.arrayBuffer())))
      .catch(() => {});
  }, [musicKey, p.musicName]);

  // Voix déjà générées : on les recharge sans rien redemander au serveur
  const clipFor = (sc: Scene) => (serverVoice && sc.text.trim() ? clips[clipKey(p.voice, p.rate, sc.text)] : undefined);
  const textsSig = p.scenes.map((s) => s.text).join("|");
  useEffect(() => {
    if (!serverVoice) return;
    let off = false;
    (async () => {
      for (const sc of p.scenes) {
        const key = clipKey(p.voice, p.rate, sc.text);
        if (!sc.text.trim() || clips[key]) continue;
        const b = await getBlob(key).catch(() => undefined);
        if (!b || off) continue;
        const buffer = await audioCtx().decodeAudioData(await b.arrayBuffer()).catch(() => null);
        if (buffer && !off) setClips((c) => ({ ...c, [key]: { buffer, duration: buffer.duration } }));
      }
    })();
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.voice, p.rate, textsSig]);

  const talkFor = (sc: Scene) => (serverVoice ? clipFor(sc)?.duration ?? 0 : sc.text.trim() ? readTime(sc.text) - 0.5 : 0);

  // ---------- Narration → scènes ----------
  function split() {
    const parts = p.narration.split(/\n+/).map((s) => s.trim()).filter(Boolean);
    if (!parts.length) {
      setNotice("Écris d'abord ta narration (une ligne = une scène).");
      return;
    }
    if (p.scenes.length && !window.confirm("Redécouper ? Les dessins déjà faits sont gardés dans l'ordre, seuls les textes et durées changent.")) return;
    const scenes = parts.map((text, i): Scene => {
      const old = p.scenes[i];
      const duration = old ? Math.max(old.duration, readTime(text)) : readTime(text);
      return old
        ? { ...old, text, duration, anim: { ...old.anim, duration } }
        : { id: uid(), text, duration, anim: starterAnim(p, i, duration), camera: i % 2 ? "zoomIn" : "fixed", transition: i ? "fade" : "cut", speaker: "auto" };
    });
    set({ scenes });
    setT(0);
    setNotice(`✓ ${scenes.length} scène(s) prête(s). Clique sur « Animer » pour dessiner chaque scène${serverVoice ? ", puis sur « Générer les voix »" : ""}.`);
  }
  function addScene() {
    const duration = 3;
    set({ scenes: [...p.scenes, { id: uid(), text: "", duration, anim: starterAnim(p, p.scenes.length, duration), camera: "fixed", transition: p.scenes.length ? "fade" : "cut", speaker: "auto" }] });
  }
  function move(i: number, d: -1 | 1) {
    const list = [...p.scenes];
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    set({ scenes: list });
  }
  function addAssetTo(sc: Scene, id: string) {
    const S = Math.min(W, H);
    const n = sc.anim.objects.filter((o) => o.kind === "asset").length;
    const o = newAssetObject(id, W * (0.25 + 0.5 * ((n * 0.37) % 1)), H * 0.45, S * 0.28);
    if (!o) return;
    const popped = applyPreset(o, "pop", 0.2, W, H, sc.duration);
    setScene(sc.id, { anim: { ...sc.anim, objects: [...sc.anim.objects, popped] } });
    setAddOpen(null);
  }

  // ---------- Voix ----------
  async function generateVoices() {
    if (!serverVoice || voicing) return;
    const todo = p.scenes.filter((s) => s.text.trim());
    if (!todo.length) return setNotice("Aucune scène n'a de texte à lire.");
    const next: Record<string, Clip> = { ...clips };
    let made = 0;
    try {
      for (const [i, sc] of todo.entries()) {
        setVoicing(`${i + 1}/${todo.length}`);
        const key = clipKey(p.voice, p.rate, sc.text);
        if (next[key]) continue;
        let blob = await getBlob(key).catch(() => undefined);
        if (!blob) {
          const r = await fetch("/api/voice", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ voice: p.voice, input: sc.text.trim(), speed: p.rate }) });
          if (!r.ok) {
            const d = await r.json().catch(() => ({}));
            throw new Error(d.error || "La voix n'a pas pu être générée.");
          }
          blob = await r.blob();
          await putBlob(key, blob).catch(() => {});
          made++;
        }
        const buffer = await audioCtx().decodeAudioData(await blob.arrayBuffer());
        next[key] = { buffer, duration: buffer.duration };
      }
      setClips(next);
      if (p.fitVoice) {
        setP((cur) => ({
          ...cur,
          scenes: cur.scenes.map((s) => {
            const c = s.text.trim() ? next[clipKey(cur.voice, cur.rate, s.text)] : undefined;
            if (!c) return s;
            const d = Math.max(1.5, Math.ceil((c.duration + 0.5) * 2) / 2);
            return { ...s, duration: d, anim: { ...s.anim, duration: d } };
          }),
        }));
      }
      setNotice(`✓ Voix prêtes (${made} nouvelle(s), ${todo.length - made} déjà en mémoire).${p.fitVoice ? " Les scènes durent maintenant le temps de la voix." : ""}`);
    } catch (e) {
      setClips(next);
      setNotice("⚠️ " + (e instanceof Error ? e.message : "Erreur de voix."));
    } finally {
      setVoicing(null);
    }
  }

  async function pickMusic(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("audio/") || file.size > 25 * 1024 * 1024) return setNotice("Musique refusée : un fichier audio de 25 Mo maximum.");
    try {
      const buffer = await audioCtx().decodeAudioData(await file.arrayBuffer());
      await putBlob(musicKey, file).catch(() => {});
      setMusic(buffer);
      set({ musicName: file.name });
    } catch {
      setNotice("⚠️ Ce fichier audio ne peut pas être lu.");
    }
  }
  function removeMusic() {
    delBlob(musicKey).catch(() => {});
    setMusic(null);
    set({ musicName: "" });
  }

  // Programme la voix et la musique à partir de l'instant "from" (aperçu et export)
  function scheduleAudio(ctx: AudioContext, out: AudioNode, from: number) {
    const now = ctx.currentTime + 0.05;
    const list: AudioScheduledSourceNode[] = [];
    let start = 0;
    for (const sc of p.scenes) {
      const c = clipFor(sc);
      if (c && start + c.duration > from) {
        const src = ctx.createBufferSource();
        src.buffer = c.buffer;
        src.connect(out);
        src.start(now + Math.max(0, start - from), Math.max(0, from - start));
        list.push(src);
      }
      start += sc.duration;
    }
    if (music) {
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      gain.gain.value = p.musicVolume;
      src.buffer = music;
      src.loop = true;
      src.connect(gain).connect(out);
      src.start(now, from % music.duration);
      src.stop(now + Math.max(0.1, total - from));
      list.push(src);
    }
    return { list, now };
  }
  function stopAudio() {
    sources.current.forEach((s) => { try { s.stop(); } catch { /* déjà arrêtée */ } });
    sources.current = [];
  }

  // ---------- Lecture (l'horloge du son mène l'image : tout reste synchronisé) ----------
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const loop = () => {
      const c = clock.current;
      if (c) {
        const n = c.t0 + (audioCtx().currentTime - c.ctx0);
        if (n >= total) {
          setT(total);
          setPlaying(false);
          return;
        }
        setT(Math.max(c.t0, n));
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, total]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const frame = useMemo(() => filmFrame(p, t, talkFor), [p, t, clips]);

  // Voix du navigateur (aperçu seulement)
  useEffect(() => {
    if (serverVoice || !playing || !frame.scene || !("speechSynthesis" in window)) return;
    if (spoken.current === frame.scene.id) return;
    spoken.current = frame.scene.id;
    window.speechSynthesis.cancel();
    if (!frame.scene.text.trim()) return;
    const u = new SpeechSynthesisUtterance(frame.scene.text);
    u.lang = "fr-FR";
    u.rate = p.rate;
    window.speechSynthesis.speak(u);
  }, [playing, serverVoice, frame.scene, p.rate]);

  useEffect(() => {
    if (!playing) {
      spoken.current = null;
      stopAudio();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    }
  }, [playing]);
  useEffect(() => () => { stopAudio(); if ("speechSynthesis" in window) window.speechSynthesis.cancel(); }, []);

  async function play() {
    if (!p.scenes.length) return;
    if (playing) return setPlaying(false);
    const from = t >= total - 0.01 ? 0 : t;
    const ctx = audioCtx();
    await ctx.resume();
    const { list, now } = scheduleAudio(ctx, ctx.destination, from);
    sources.current = list;
    clock.current = { ctx0: now, t0: from };
    spoken.current = null;
    setT(from);
    setPlaying(true);
  }

  // ---------- Export vidéo (WebM avec le son) ----------
  async function exportVideo() {
    if (!p.scenes.length || exporting !== null) return;
    if (typeof MediaRecorder === "undefined") return setNotice("⚠️ Ton navigateur ne sait pas enregistrer de vidéo. Essaie avec Chrome ou Edge.");
    if (serverVoice && p.scenes.some((s) => s.text.trim() && !clipFor(s))) {
      if (!window.confirm("Certaines voix ne sont pas encore générées : ces scènes seront muettes. Continuer ?")) return;
    }
    setPlaying(false);
    const scale = 720 / Math.min(W, H);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(H * scale);
    const c2d = canvas.getContext("2d")!;
    const ctx = audioCtx();
    await ctx.resume();
    const dest = ctx.createMediaStreamDestination();
    const stream = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
    const type = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find((m) => MediaRecorder.isTypeSupported(m)) ?? "video/webm";
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6_000_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise<void>((resolve) => (rec.onstop = () => resolve()));
    const draw = async (time: number) => {
      const img = new Image();
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(filmFrame(p, time, talkFor).svg);
      await img.decode();
      c2d.fillStyle = "#000";
      c2d.fillRect(0, 0, canvas.width, canvas.height);
      c2d.drawImage(img, 0, 0, canvas.width, canvas.height);
    };

    setExporting(0);
    await draw(0);
    rec.start(250);
    const { list, now } = scheduleAudio(ctx, dest, 0);
    for (;;) {
      const time = ctx.currentTime - now;
      if (time >= total) break;
      await draw(Math.max(0, time));
      setExporting(Math.round((Math.max(0, time) / total) * 100));
      await new Promise((r) => requestAnimationFrame(r));
    }
    await draw(total);
    await new Promise((r) => setTimeout(r, 250));
    rec.stop();
    list.forEach((s) => { try { s.stop(); } catch { /* fini */ } });
    await done;
    const blob = new Blob(chunks, { type: "video/webm" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${p.title.trim() || "animation"}.webm`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    setExporting(null);
    setNotice(serverVoice || music ? "✓ Vidéo téléchargée avec le son." : "✓ Vidéo téléchargée (la voix du navigateur ne peut pas être enregistrée : choisis une autre voix pour avoir le son).");
  }

  const editingScene = p.scenes.find((s) => s.id === editing) ?? null;
  let acc = 0;
  const marks = p.scenes.map((s) => {
    const at = acc;
    acc += s.duration;
    return { id: s.id, at };
  });
  const chars = p.scenes.reduce((n, s) => n + s.text.trim().length, 0);
  const voicesReady = serverVoice ? p.scenes.filter((s) => s.text.trim() && clipFor(s)).length : 0;
  const voicesNeeded = p.scenes.filter((s) => s.text.trim()).length;

  return (
    <>
    <div className="a2">
      <button type="button" className="a2-back" onClick={onBack}>← Types de vidéo</button>

      <header className="a2-head">
        <span className="a2-num">06</span>
        <div>
          <h2>Animation vectorielle 2D</h2>
          <p>Écris ta narration, dessine chaque scène, anime tes personnages : le film se monte tout seul.</p>
        </div>
      </header>

      <div className="a2-grid">
        <div className="a2-left">
          {/* 1 · Projet */}
          <section className="a2-card">
            <h3><span>1</span> Le projet</h3>
            <label className="a2-field">Titre
              <input value={p.title} onChange={(e) => set({ title: e.target.value })} />
            </label>
            <div className="a2-row">
              <span>Format</span>
              {(["9:16", "16:9"] as const).map((f) => (
                <button key={f} className={p.format === f ? "on" : ""} onClick={() => {
                  if (p.format === f) return;
                  if (p.scenes.length && !window.confirm("Changer de format ? Les dessins déjà faits ne seront pas recadrés.")) return;
                  set({ format: f });
                }}>
                  {f === "9:16" ? "📱 Vertical 9:16" : "🖥️ Horizontal 16:9"}
                </button>
              ))}
            </div>
            <div className="a2-row">
              <span>Fond</span>
              {PAPERS.map((c) => <button key={c} className={`a2-paper${p.paper === c ? " on" : ""}`} style={{ background: c }} aria-label={`Fond ${c}`} onClick={() => set({ paper: c })} />)}
            </div>
            <div className="a2-row">
              <span>Nouvelles scènes</span>
              {STARTERS.map((s) => <button key={s.id} className={p.starter === s.id ? "on" : ""} onClick={() => set({ starter: s.id })}>{s.label}</button>)}
            </div>
          </section>

          {/* 2 · Narration */}
          <section className="a2-card">
            <h3><span>2</span> La narration</h3>
            <textarea
              rows={6}
              value={p.narration}
              placeholder={"Une ligne = une scène.\nExemple :\nVoici Léo, il part au travail.\nSoudain, il voit un chat sur la route.\nIl s'arrête et lui dit bonjour."}
              onChange={(e) => set({ narration: e.target.value })}
            />
            <div className="a2-row">
              <button className="a2-primary" onClick={split}>✂️ Découper en scènes</button>
              <small>{words(p.narration)} mots · environ {Math.round(words(p.narration) / 2.5)} s</small>
            </div>
          </section>

          {/* 3 · Voix et musique */}
          <section className="a2-card">
            <h3><span>3</span> Voix et musique</h3>
            <div className="a2-row">
              <span>Voix</span>
              <select value={p.voice} onChange={(e) => set({ voice: e.target.value })}>
                <option value="browser">🌐 Voix du navigateur (aperçu, sans son à l'export)</option>
                <optgroup label="Voix gratuites du serveur">
                  {VOICES.map((v) => <option key={v.id} value={v.id}>{v.name} · {v.hint}</option>)}
                </optgroup>
                {eleven.length > 0 && (
                  <optgroup label="ElevenLabs">
                    {eleven.map((v) => <option key={v.id} value={"el:" + v.id}>{v.name}</option>)}
                  </optgroup>
                )}
              </select>
            </div>
            <div className="a2-row">
              <span>Vitesse</span>
              <input type="range" min={0.8} max={1.3} step={0.05} value={p.rate} onChange={(e) => set({ rate: Number(e.target.value) })} />
              <small>× {p.rate.toFixed(2)}</small>
            </div>
            {serverVoice && (
              <>
                <div className="a2-row">
                  <button className="a2-primary" onClick={generateVoices} disabled={Boolean(voicing) || !voicesNeeded}>
                    {voicing ? `⏳ Voix ${voicing}…` : "🎙️ Générer les voix"}
                  </button>
                  <small>{voicesReady}/{voicesNeeded} prête(s){p.voice.startsWith("el:") ? ` · environ ${chars} crédits ElevenLabs` : ""}</small>
                </div>
                <label className="a2-check"><input type="checkbox" checked={p.fitVoice} onChange={(e) => set({ fitVoice: e.target.checked })} /> La durée de chaque scène suit sa voix</label>
              </>
            )}
            <label className="a2-check"><input type="checkbox" checked={p.lipSync} onChange={(e) => set({ lipSync: e.target.checked })} /> Le personnage bouge la bouche pendant la voix</label>
            <div className="a2-row">
              <span>Musique</span>
              {p.musicName ? (
                <>
                  <small className="a2-music">🎵 {p.musicName}</small>
                  <button className="a2-del" onClick={removeMusic}>Retirer</button>
                </>
              ) : (
                <label className="a2-upload">
                  ＋ Importer une musique
                  <input type="file" accept="audio/*" hidden onChange={(e) => { pickMusic(e.target.files?.[0]); e.target.value = ""; }} />
                </label>
              )}
            </div>
            {p.musicName && (
              <div className="a2-row">
                <span>Volume musique</span>
                <input type="range" min={0} max={1} step={0.05} value={p.musicVolume} onChange={(e) => set({ musicVolume: Number(e.target.value) })} />
                <small>{Math.round(p.musicVolume * 100)} %</small>
              </div>
            )}
          </section>

          {/* 4 · Scènes */}
          <section className="a2-card">
            <h3><span>4</span> Les scènes <small>{p.scenes.length} · {total.toFixed(1)} s</small></h3>
            {p.scenes.length === 0 && <p className="a2-empty">Découpe ta narration pour créer les scènes, ou ajoute-en une à la main.</p>}
            <div className="a2-scenes">
              {p.scenes.map((s, i) => {
                const persons = s.anim.objects.filter((o) => o.kind === "person");
                const clip = clipFor(s);
                return (
                  <article key={s.id} className={`a2-scene${frame.scene?.id === s.id ? " live" : ""}`}>
                    <button className="a2-thumb-btn" onClick={() => { setPlaying(false); setT(marks[i].at + 0.01); }} title="Voir cette scène">
                      <SceneThumb anim={s.anim} W={W} H={H} />
                    </button>
                    <div className="a2-scene-info">
                      <strong>Scène {i + 1} {clip && <em className="a2-voice-ok">🎙️ {clip.duration.toFixed(1)} s</em>}</strong>
                      <textarea rows={2} value={s.text} placeholder="Texte dit pendant cette scène" onChange={(e) => setScene(s.id, { text: e.target.value })} />
                      <div className="a2-row">
                        <label>Durée <input type="number" min={1} max={30} step={0.5} value={s.duration} onChange={(e) => { const d = Math.min(30, Math.max(1, Number(e.target.value) || 3)); setScene(s.id, { duration: d, anim: { ...s.anim, duration: d } }); }} /> s</label>
                        <label>🎥 <select value={s.camera ?? "fixed"} onChange={(e) => setScene(s.id, { camera: e.target.value as Camera })}>{CAMERAS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
                        {i > 0 && <label>↪ <select value={s.transition ?? "cut"} onChange={(e) => setScene(s.id, { transition: e.target.value as Transition })}>{TRANSITIONS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>}
                        {persons.length > 0 && (
                          <label>🗣️ <select value={s.speaker ?? "auto"} onChange={(e) => setScene(s.id, { speaker: e.target.value })}>
                            <option value="auto">{persons[0].name} parle</option>
                            {persons.slice(1).map((o) => <option key={o.id} value={o.id}>{o.name} parle</option>)}
                            <option value="none">Personne ne parle</option>
                          </select></label>
                        )}
                      </div>
                      <div className="a2-row">
                        <button className="a2-primary small" onClick={() => { setPlaying(false); setEditing(s.id); }}>✏️ Animer</button>
                        <button onClick={() => setAddOpen(addOpen === s.id ? null : s.id)}>＋ Dessin</button>
                        <button onClick={() => move(i, -1)} disabled={i === 0} aria-label="Monter">↑</button>
                        <button onClick={() => move(i, 1)} disabled={i === p.scenes.length - 1} aria-label="Descendre">↓</button>
                        <button className="a2-del" onClick={() => window.confirm(`Supprimer la scène ${i + 1} ?`) && set({ scenes: p.scenes.filter((x) => x.id !== s.id) })} aria-label="Supprimer">🗑</button>
                      </div>
                      {addOpen === s.id && (
                        <div className="a2-assets">
                          {ASSETS.map((a) => (
                            <button key={a.id} title={a.label} onClick={() => addAssetTo(s, a.id)}>
                              <span dangerouslySetInnerHTML={{ __html: `<svg viewBox="-55 -55 110 110">${a.svg(a.color)}</svg>` }} />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
            <button className="a2-add" onClick={addScene}>＋ Ajouter une scène</button>
          </section>
        </div>

        {/* 5 · Le film */}
        <aside className="a2-right">
          <section className="a2-card a2-player">
            <h3><span>5</span> Ton film</h3>
            <div className="a2-screen" style={{ aspectRatio: `${W} / ${H}` }}>
              {p.scenes.length ? <div className="a2-svg" dangerouslySetInnerHTML={{ __html: frame.svg }} /> : <p>Ton film apparaîtra ici.</p>}
            </div>
            <div className="a2-bar" onPointerDown={(e) => { setPlaying(false); const r = e.currentTarget.getBoundingClientRect(); setT(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * total); }}>
              {marks.slice(1).map((m) => <i key={m.id} style={{ left: `${(m.at / (total || 1)) * 100}%` }} />)}
              <b style={{ width: `${(t / (total || 1)) * 100}%` }} />
            </div>
            <div className="a2-row">
              <button className="a2-play" onClick={play} disabled={!p.scenes.length}>{playing ? "⏸" : "▶"}</button>
              <span className="a2-time">{t.toFixed(1)} / {total.toFixed(1)} s</span>
              <label className="a2-check"><input type="checkbox" checked={p.captions} onChange={(e) => set({ captions: e.target.checked })} /> Sous-titres</label>
            </div>
            <button className="a2-export" onClick={exportVideo} disabled={!p.scenes.length || exporting !== null}>
              {exporting !== null ? `⏳ Enregistrement… ${exporting} %` : "🎬 Exporter la vidéo"}
            </button>
            <small className="a2-note">L'export se fait en temps réel ({Math.ceil(total)} s) : garde cet onglet ouvert.</small>
          </section>
          {notice && <p className={notice.startsWith("✓") ? "a2-notice ok" : "a2-notice"}>{notice}</p>}
        </aside>
      </div>
    </div>

      {/* Le studio est en dehors de .a2 pour ne pas recevoir les styles de la page */}
      {editingScene && (
        <VectorStudio
          W={W}
          H={H}
          initial={{ ...editingScene.anim, name: `Scène ${p.scenes.indexOf(editingScene) + 1}`, duration: editingScene.duration }}
          onSave={(anim) => { setScene(editingScene.id, { anim, duration: anim.duration }); setEditing(null); }}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

// Filet de sécurité : une erreur affiche un message au lieu d'un écran noir
class Anim2DSafe extends Component<Props & { children?: ReactNode }, { error: string }> {
  state = { error: "" };
  static getDerivedStateFromError(e: unknown) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
  render() {
    if (!this.state.error) return <Anim2DStudio storageKey={this.props.storageKey} onBack={this.props.onBack} />;
    return (
      <div className="a2">
        <button type="button" className="a2-back" onClick={this.props.onBack}>← Types de vidéo</button>
        <section className="a2-card">
          <h3>⚠️ Le projet n'a pas pu s'ouvrir</h3>
          <p className="a2-empty">Erreur : {this.state.error}</p>
          <div className="a2-row">
            <button onClick={() => this.setState({ error: "" })}>↻ Réessayer</button>
            <button
              className="a2-del"
              onClick={() => {
                if (!window.confirm("Effacer ce projet et repartir de zéro ?")) return;
                try { localStorage.removeItem(this.props.storageKey); } catch { /* rien */ }
                this.setState({ error: "" });
              }}
            >
              🗑 Repartir d'un projet vide
            </button>
          </div>
        </section>
      </div>
    );
  }
}

export default Anim2DSafe;