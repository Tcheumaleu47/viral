import { Component, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ARENAS, arenaDef, drawArena, type ArenaId } from "./fightArenas";
import { ACTIONS, DEFAULT_PROJECT, autoFight, boxSize, buildTimeline, renderBox, videoAt, type Action, type ActionKind, type FightProject } from "./fightEngine";
import { OUTFITS, POSES, PRESET_FIGHTERS, drawFighter, type Fighter, type HairStyle } from "./fightRig";
import { playSfx } from "./fightSfx";
import "./fight.css";

// ⚔️ Combat animé : deux combattants, une chorégraphie, une vidéo verticale prête pour TikTok.

const uid = () => Math.random().toString(36).slice(2, 9);
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const LENGTHS = [15, 30, 45, 60];
const HAIRS: { id: HairStyle; label: string }[] = [
  { id: "short", label: "Courts" },
  { id: "swoop", label: "Mèche" },
  { id: "slick", label: "Plaqués" },
  { id: "spiky", label: "En pics" },
  { id: "long", label: "Longs" },
  { id: "bald", label: "Chauve" },
];
const SKINS = ["#ffe0c4", "#f2c9a0", "#e0a878", "#b97a4f", "#8a5634", "#5c3a21"];

function load(key: string): FightProject {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const p = JSON.parse(raw) as FightProject;
      if (Array.isArray(p.fighters) && p.fighters.length === 2 && Array.isArray(p.actions) && Array.isArray(p.arenas)) {
        const base = DEFAULT_PROJECT([clone(PRESET_FIGHTERS[1].f), clone(PRESET_FIGHTERS[0].f)]);
        return { ...base, ...p };
      }
    }
  } catch {
    /* projet illisible */
  }
  const p = DEFAULT_PROJECT([clone(PRESET_FIGHTERS[1].f), clone(PRESET_FIGHTERS[0].f)]);
  p.actions = autoFight(p, { seconds: 30, winner: 0, seed: 7 });
  return p;
}

// ---------- Musique gardée dans le navigateur ----------
function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("viral-fight", 1);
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
let sharedCtx: AudioContext | null = null;
const audioCtx = () => (sharedCtx ??= new AudioContext());

// ---------- Petits aperçus ----------
function Avatar({ f, face }: { f: Fighter; face: number }) {
  const W = 140, H = 170, s = 70;
  const svg = drawFighter(f, { x: 0, y: 0, rot: 0, face, pose: POSES.idle, vx: 0, vy: 0, glowEyes: false, scale: 1 }, (x, y) => [W / 2 + x * s, H - 14 - y * s], s, 0.3);
  return <div className="fs-avatar" dangerouslySetInnerHTML={{ __html: `<svg viewBox="0 0 ${W} ${H}">${svg}</svg>` }} />;
}
function ArenaThumb({ id }: { id: ArenaId }) {
  const W = 200, H = 120;
  const ground = arenaDef(id).ground;
  return <div className="fs-arena-img" dangerouslySetInnerHTML={{ __html: `<svg viewBox="0 0 ${W} ${H}">${drawArena(id, { cx: 0, cy: ground ? 1.6 : 6, s: 26 }, W, H, 0)}</svg>` }} />;
}

// ---------- Carte d'un combattant ----------
function FighterCard({ f, side, onChange }: { f: Fighter; side: 0 | 1; onChange: (f: Fighter) => void }) {
  const set = (part: Partial<Fighter>) => onChange({ ...f, ...part });
  const hero = f.style === "hero";
  const outfit = f.outfit ?? "suit";
  const suitLook = outfit === "suit";
  return (
    <div className={`fs-fighter side-${side}`}>
      <div className="fs-fighter-top">
        <Avatar f={f} face={side ? -1 : 1} />
        <div className="fs-fighter-main">
          <span className="fs-tag">{side ? "Combattant B" : "Combattant A"}</span>
          <input className="fs-name" value={f.name} maxLength={24} onChange={(e) => set({ name: e.target.value })} aria-label="Nom du combattant" />
          <div className="fs-seg">
            <button className={hero ? "on" : ""} onClick={() => set({ style: "hero", weapon: f.weapon === "gun" ? "none" : f.weapon })}>🦸 Héros</button>
            <button className={!hero ? "on" : ""} onClick={() => set({ style: "stick" })}>🕴️ Bâton</button>
          </div>
        </div>
      </div>

      <div className="fs-presets">
        {PRESET_FIGHTERS.map((p) => (
          <button key={p.id} title={`Modèle ${p.label}`} onClick={() => onChange(clone(p.f))}>
            <span style={{ background: p.f.style === "stick" ? p.f.suit : `linear-gradient(135deg, ${p.f.suit} 55%, ${p.f.cape !== "none" ? p.f.cape : p.f.accent} 55%)` }} />
            {p.label}
          </button>
        ))}
      </div>

      {hero && (
        <div className="fs-row">
          <span>Tenue</span>
          <div className="fs-chips">
            {OUTFITS.map((o) => (
              <button key={o.id} className={outfit === o.id ? "on" : ""} onClick={() => set({ outfit: o.id, top: f.top ?? f.suit, pants: f.pants ?? (o.id === "gi" ? f.top ?? f.suit : "#2b4c7e"), shoes: f.shoes ?? "#f1f3f5" })}>{o.label}</button>
            ))}
          </div>
        </div>
      )}

      <div className="fs-colors">
        {(!hero || suitLook) && <label>{hero ? "Costume" : "Couleur"}<input type="color" value={f.suit} onChange={(e) => set({ suit: e.target.value, ...(hero ? {} : { accent: e.target.value, skin: e.target.value, hair: e.target.value }) })} /></label>}
        {hero && suitLook && <label>Gants & bottes<input type="color" value={f.accent} onChange={(e) => set({ accent: e.target.value })} /></label>}
        {hero && !suitLook && outfit !== "boxer" && <label>Haut<input type="color" value={f.top ?? f.suit} onChange={(e) => set({ top: e.target.value })} /></label>}
        {hero && !suitLook && <label>{outfit === "boxer" ? "Short" : "Bas"}<input type="color" value={f.pants ?? f.suit} onChange={(e) => set({ pants: e.target.value })} /></label>}
        {hero && !suitLook && outfit !== "gi" && <label>Chaussures<input type="color" value={f.shoes ?? f.accent} onChange={(e) => set({ shoes: e.target.value })} /></label>}
        {hero && (outfit === "boxer" || outfit === "gi") && <label>{outfit === "boxer" ? "Gants" : "Ceinture"}<input type="color" value={f.accent} onChange={(e) => set({ accent: e.target.value })} /></label>}
        {hero && (
          <label>
            Cape
            <span className="fs-cape">
              <input type="checkbox" checked={f.cape !== "none"} onChange={(e) => set({ cape: e.target.checked ? f.accent : "none", capeInner: f.accent })} />
              {f.cape !== "none" && <input type="color" value={f.cape} onChange={(e) => set({ cape: e.target.value })} />}
              {f.cape !== "none" && <input type="color" value={f.capeInner} title="Bande de la cape" onChange={(e) => set({ capeInner: e.target.value })} />}
            </span>
          </label>
        )}
        {hero && <label>Cheveux<input type="color" value={f.hair} onChange={(e) => set({ hair: e.target.value })} /></label>}
      </div>

      {hero && (
        <>
          <div className="fs-row">
            <span>Coiffure</span>
            <div className="fs-chips">
              {HAIRS.map((h) => <button key={h.id} className={f.hairStyle === h.id ? "on" : ""} onClick={() => set({ hairStyle: h.id })}>{h.label}</button>)}
            </div>
          </div>
          <div className="fs-row">
            <span>Peau</span>
            <div className="fs-skins">
              {SKINS.map((c) => <button key={c} className={f.skin === c ? "on" : ""} style={{ background: c }} aria-label={`Peau ${c}`} onClick={() => set({ skin: c })} />)}
            </div>
            {suitLook && <label className="fs-check"><input type="checkbox" checked={f.emblem} onChange={(e) => set({ emblem: e.target.checked })} /> Emblème</label>}
          </div>
        </>
      )}

      <div className="fs-row">
        <span>Pouvoirs</span>
        <div className="fs-chips">
          <button className={f.powers.fly ? "on" : ""} onClick={() => set({ powers: { ...f.powers, fly: !f.powers.fly } })}>🚀 Vol</button>
          <button className={f.powers.laser ? "on" : ""} onClick={() => set({ powers: { ...f.powers, laser: !f.powers.laser } })}>🔴 Lasers</button>
          <button className={f.weapon === "gun" ? "on" : ""} onClick={() => set({ weapon: f.weapon === "gun" ? "none" : "gun" })}>🔫 Pistolet</button>
          <button className={f.weapon === "sword" ? "on" : ""} onClick={() => set({ weapon: f.weapon === "sword" ? "none" : "sword" })}>🗡️ Épée</button>
        </div>
      </div>
    </div>
  );
}

interface Props { storageKey: string; onBack: () => void }

function FightStudioInner({ storageKey, onBack }: Props) {
  const [p, setP] = useState<FightProject>(() => load(storageKey));
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [length, setLength] = useState(30);
  const [winner, setWinner] = useState<0 | 1 | -1>(0);
  const [attacker, setAttacker] = useState<0 | 1>(0);
  const [exporting, setExporting] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [music, setMusic] = useState<AudioBuffer | null>(null);
  const fps: 30 | 60 = p.fps ?? 60;
  const [autoTitle, setAutoTitle] = useState(() => p.title === `${p.fighters[0].name} Vs ${p.fighters[1].name}`);
  const sources = useRef<AudioScheduledSourceNode[]>([]);
  const clock = useRef<{ ctx0: number; v0: number } | null>(null);
  const musicKey = `musique-${storageKey}`;

  const tl = useMemo(() => buildTimeline(p), [p]);
  const total = tl.videoDur;
  const box = boxSize(p);
  const svg = useMemo(() => renderBox(p, tl, Math.min(t, total)), [p, tl, t, total]);

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(p)); } catch { /* plein */ }
  }, [p, storageKey]);
  useEffect(() => {
    if (!p.musicName) return;
    store<Blob>("readonly", (s) => s.get(musicKey))
      .then(async (b) => b && setMusic(await audioCtx().decodeAudioData(await b.arrayBuffer())))
      .catch(() => {});
  }, [musicKey, p.musicName]);

  const set = (part: Partial<FightProject>) => setP((cur) => ({ ...cur, ...part }));
  function setFighter(i: 0 | 1, f: Fighter) {
    setP((cur) => {
      const fighters = [...cur.fighters] as [Fighter, Fighter];
      fighters[i] = f;
      return { ...cur, fighters, title: autoTitle ? `${fighters[0].name} Vs ${fighters[1].name}` : cur.title };
    });
  }
  function toggleArena(id: ArenaId) {
    if (!arenaDef(id).ground) return;
    const list = p.arenas.includes(id) ? p.arenas.filter((a) => a !== id) : [...p.arenas, id];
    if (!list.length) return;
    set({ arenas: list });
  }
  function generate() {
    const w: 0 | 1 = winner === -1 ? (Math.random() < 0.5 ? 0 : 1) : winner;
    stop();
    set({ actions: autoFight(p, { seconds: length, winner: w, seed: Math.floor(Math.random() * 100000) }) });
    setT(0);
    setNotice(`✓ Nouveau combat de ${length} s généré : ${p.fighters[w].name} gagne. Clique sur ▶ pour le voir.`);
  }
  const addAction = (kind: ActionKind) => set({ actions: [...p.actions, { id: uid(), kind, actor: attacker }] });
  const updateAction = (id: string, part: Partial<Action>) => set({ actions: p.actions.map((a) => (a.id === id ? { ...a, ...part } : a)) });
  function moveAction(i: number, d: -1 | 1) {
    const list = [...p.actions];
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    set({ actions: list });
  }

  // ---------- Son ----------
  function schedule(ctx: BaseAudioContext, out: AudioNode, from: number, lead = 0.06) {
    const now = ctx.currentTime + lead;
    const list: AudioScheduledSourceNode[] = [];
    // limiteur : plusieurs coups en même temps ne saturent jamais le son
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.15;
    limiter.connect(out);
    const sfxGain = ctx.createGain();
    sfxGain.gain.value = p.sfxVolume * 0.7;
    sfxGain.connect(limiter);
    for (const e of tl.sfx) {
      const v = videoAt(tl, e.t);
      if (v < from - 0.02) continue;
      playSfx(ctx, sfxGain, e.kind, now + (v - from), e.dur ?? 0.5);
    }
    if (music) {
      const src = ctx.createBufferSource();
      const g = ctx.createGain();
      g.gain.value = p.musicVolume;
      src.buffer = music;
      src.loop = true;
      src.connect(g).connect(limiter);
      src.start(now, from % music.duration);
      src.stop(now + Math.max(0.1, total - from));
      list.push(src);
    }
    return { list, now, sfxGain };
  }
  const gainRef = useRef<GainNode | null>(null);
  function stop() {
    sources.current.forEach((s) => { try { s.stop(); } catch { /* fini */ } });
    sources.current = [];
    if (gainRef.current) { gainRef.current.disconnect(); gainRef.current = null; }
    setPlaying(false);
  }
  async function play() {
    if (playing) return stop();
    const from = t >= total - 0.02 ? 0 : t;
    const ctx = audioCtx();
    await ctx.resume();
    const { list, now, sfxGain } = schedule(ctx, ctx.destination, from);
    sources.current = list;
    gainRef.current = sfxGain;
    clock.current = { ctx0: now, v0: from };
    setT(from);
    setPlaying(true);
  }
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const loop = () => {
      const c = clock.current;
      if (c) {
        const v = c.v0 + Math.max(0, audioCtx().currentTime - c.ctx0);
        if (v >= total) { setT(total); stop(); return; }
        setT(v);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, total]);
  useEffect(() => () => stop(), []); // eslint-disable-line react-hooks/exhaustive-deps

  async function pickMusic(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("audio/") || file.size > 25 * 1024 * 1024) return setNotice("Musique refusée : un fichier audio de 25 Mo maximum.");
    try {
      const buf = await audioCtx().decodeAudioData(await file.arrayBuffer());
      await store("readwrite", (s) => { s.put(file, musicKey); }).catch(() => {});
      setMusic(buf);
      set({ musicName: file.name });
    } catch {
      setNotice("⚠️ Ce fichier audio ne peut pas être lu.");
    }
  }

  // ---------- Export MP4 1080 × 1920, image par image (aucune saccade) ----------
  async function renderWav(): Promise<Blob> {
    const rate = 48000;
    const len = Math.ceil((total + 0.3) * rate);
    const off = new OfflineAudioContext(2, len, rate);
    schedule(off, off.destination, 0, 0);
    const buf = await off.startRendering();
    // WAV 16 bits stéréo
    const n = buf.length, data = new DataView(new ArrayBuffer(44 + n * 4));
    const w = (o: number, str: string) => [...str].forEach((ch, i) => data.setUint8(o + i, ch.charCodeAt(0)));
    w(0, "RIFF"); data.setUint32(4, 36 + n * 4, true); w(8, "WAVE"); w(12, "fmt ");
    data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, 2, true);
    data.setUint32(24, rate, true); data.setUint32(28, rate * 4, true); data.setUint16(32, 4, true); data.setUint16(34, 16, true);
    w(36, "data"); data.setUint32(40, n * 4, true);
    const L = buf.getChannelData(0), R = buf.getChannelData(1);
    for (let i = 0, o = 44; i < n; i++, o += 4) {
      data.setInt16(o, Math.max(-1, Math.min(1, L[i])) * 32767, true);
      data.setInt16(o + 2, Math.max(-1, Math.min(1, R[i])) * 32767, true);
    }
    return new Blob([data.buffer], { type: "audio/wav" });
  }

  async function exportVideo() {
    if (exporting || !p.actions.length) return;
    stop();
    const FPS = fps, OW = 1080, OH = 1920;
    const canvas = document.createElement("canvas");
    canvas.width = OW; canvas.height = OH;
    const c2d = canvas.getContext("2d")!;
    const small = document.createElement("canvas");
    small.width = 270; small.height = 480;
    const s2d = small.getContext("2d")!;
    const bw = OW, bh = Math.round((OW * box.H) / box.W), by = Math.round((OH - bh) / 2);
    const draw = async (v: number) => {
      const img = new Image();
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(renderBox(p, tl, v));
      await img.decode();
      // fond : la même image, agrandie et floutée (comme sur TikTok)
      const sc = Math.max(270 / bw, 480 / bh) * 1.1;
      s2d.filter = "blur(7px) brightness(0.85)";
      s2d.drawImage(img, (270 - bw * sc) / 2, (480 - bh * sc) / 2, bw * sc, bh * sc);
      s2d.filter = "none";
      c2d.imageSmoothingQuality = "high";
      c2d.drawImage(small, 0, 0, OW, OH);
      c2d.drawImage(img, 0, by, bw, bh);
      drawTitle(c2d, p.title, OW, by);
    };
    const jpeg = () => new Promise<Blob>((r) => canvas.toBlob((b) => r(b!), "image/jpeg", 0.92));
    try {
      setExporting("Préparation du son…");
      const wav = await renderWav();
      const start = await fetch(`/api/fight/start?fps=${FPS}`, { method: "POST", headers: { "Content-Type": "audio/wav" }, body: wav });
      const sd = await start.json().catch(() => ({}));
      if (!start.ok || !sd.job) throw new Error(sd.error || "Le serveur ne répond pas. Il est bien lancé (npm run server) ?");
      const frames = Math.ceil(total * FPS) + 1;
      let pending: Promise<Response> | null = null;
      for (let i = 0; i < frames; i++) {
        await draw(Math.min(total, i / FPS));
        const blob = await jpeg();
        if (pending) {
          const r = await pending;
          if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Envoi d'une image refusé.");
        }
        pending = fetch(`/api/fight/frame?job=${sd.job}`, { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: blob });
        if (i % 3 === 0) setExporting(`Fabrication… ${Math.round(((i + 1) / frames) * 100)} %`);
      }
      if (pending) await pending;
      setExporting("Assemblage du MP4…");
      const fin = await fetch(`/api/fight/finish?job=${sd.job}`, { method: "POST" });
      if (!fin.ok) throw new Error((await fin.json().catch(() => ({}))).error || "Le MP4 n'a pas pu être assemblé.");
      const file = await fin.blob();
      const name = (p.title.trim() || "combat").replace(/[^\p{L}\p{N} _-]/gu, "").slice(0, 60) || "combat";
      const a = document.createElement("a");
      a.href = URL.createObjectURL(file);
      a.download = `${name}.mp4`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
      setNotice(`✓ Vidéo MP4 téléchargée (1080 × 1920, ${FPS} images/s), prête pour TikTok.`);
    } catch (e) {
      setNotice("⚠️ " + (e instanceof Error ? e.message : "L'export a échoué."));
    } finally {
      setExporting(null);
    }
  }

  const A = p.fighters[0], B = p.fighters[1];
  const current = (() => {
    let idx = -1;
    for (const m of tl.marks) if (m.v <= t + 0.001) idx = m.index;
    return idx;
  })();
  const missing = (kind: ActionKind, who: 0 | 1) => {
    const need = ACTIONS.find((x) => x.kind === kind)?.needs;
    const f = p.fighters[who];
    if (need === "fly") return !f.powers.fly && !p.fighters[who ? 0 : 1].powers.fly;
    if (need === "laser") return !f.powers.laser;
    if (need === "gun") return f.weapon !== "gun";
    if (need === "sword") return f.weapon !== "sword";
    return false;
  };

  return (
    <div className="fs">
      <button type="button" className="fs-back" onClick={() => { stop(); onBack(); }}>← Types de vidéo</button>
      <header className="fs-head">
        <span className="fs-logo">⚔️</span>
        <div>
          <h2>Combat animé</h2>
          <p>Choisis deux combattants, génère la bagarre en un clic, exporte une vidéo verticale prête pour TikTok.</p>
        </div>
      </header>

      <div className="fs-grid">
        <div className="fs-left">
          {/* 1 · Combattants */}
          <section className="fs-card">
            <h3><b>1</b> Les combattants</h3>
            <div className="fs-versus">
              <FighterCard f={A} side={0} onChange={(f) => setFighter(0, f)} />
              <div className="fs-vs">VS</div>
              <FighterCard f={B} side={1} onChange={(f) => setFighter(1, f)} />
            </div>
          </section>

          {/* 2 · Décors */}
          <section className="fs-card">
            <h3><b>2</b> Les décors <small>le combat change de décor après chaque écrasement</small></h3>
            <div className="fs-arenas">
              {ARENAS.map((a) => {
                const pos = p.arenas.indexOf(a.id);
                return (
                  <button key={a.id} className={`fs-arena${pos >= 0 ? " on" : ""}${a.ground ? "" : " auto"}`} onClick={() => toggleArena(a.id)} title={a.ground ? "Ajouter / retirer ce décor" : "Utilisé automatiquement pendant le vol"}>
                    <ArenaThumb id={a.id} />
                    <span>{a.icon} {a.label}</span>
                    {pos >= 0 && <em>{pos + 1}</em>}
                    {!a.ground && <i>pendant le vol</i>}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3 · Combat */}
          <section className="fs-card">
            <h3><b>3</b> Le combat <small>{p.actions.length} actions · {total.toFixed(1)} s</small></h3>
            <div className="fs-generator">
              <div className="fs-row">
                <span>Durée</span>
                <div className="fs-chips">{LENGTHS.map((l) => <button key={l} className={length === l ? "on" : ""} onClick={() => setLength(l)}>{l} s</button>)}</div>
              </div>
              <div className="fs-row">
                <span>Gagnant</span>
                <div className="fs-chips">
                  <button className={winner === 0 ? "on" : ""} onClick={() => setWinner(0)}>🏆 {A.name || "A"}</button>
                  <button className={winner === 1 ? "on" : ""} onClick={() => setWinner(1)}>🏆 {B.name || "B"}</button>
                  <button className={winner === -1 ? "on" : ""} onClick={() => setWinner(-1)}>🎲 Surprise</button>
                </div>
              </div>
              <button className="fs-big" onClick={generate}>🎲 Générer un combat</button>
            </div>

            <div className="fs-plan">
              {p.actions.map((act, i) => {
                const info = ACTIONS.find((x) => x.kind === act.kind)!;
                const who = p.fighters[act.actor];
                return (
                  <div key={act.id} className={`fs-step${i === current ? " live" : ""}${info.special ? " sp" : ""}`} onClick={() => { stop(); const m = tl.marks.find((x) => x.index === i); if (m) setT(m.v + 0.01); }}>
                    <span className="fs-num">{i + 1}</span>
                    <button
                      className="fs-who"
                      style={{ background: who.style === "stick" ? who.suit : who.suit, borderColor: who.accent }}
                      title="Changer le combattant qui agit"
                      onClick={(e) => { e.stopPropagation(); updateAction(act.id, { actor: act.actor ? 0 : 1 }); }}
                    >
                      {(who.name || (act.actor ? "B" : "A")).slice(0, 1).toUpperCase()}
                    </button>
                    <span className="fs-act">{info.icon} {info.label}</span>
                    <span className="fs-step-tools">
                      <button onClick={(e) => { e.stopPropagation(); moveAction(i, -1); }} disabled={i === 0} aria-label="Monter">↑</button>
                      <button onClick={(e) => { e.stopPropagation(); moveAction(i, 1); }} disabled={i === p.actions.length - 1} aria-label="Descendre">↓</button>
                      <button onClick={(e) => { e.stopPropagation(); set({ actions: p.actions.filter((x) => x.id !== act.id) }); }} aria-label="Supprimer">✕</button>
                    </span>
                  </div>
                );
              })}
              {!p.actions.length && <p className="fs-empty">Aucune action. Génère un combat ou ajoute des coups ci-dessous.</p>}
            </div>

            <div className="fs-palette">
              <div className="fs-row">
                <span>Ajouter un coup de</span>
                <div className="fs-seg">
                  <button className={attacker === 0 ? "on" : ""} onClick={() => setAttacker(0)}>{A.name || "A"}</button>
                  <button className={attacker === 1 ? "on" : ""} onClick={() => setAttacker(1)}>{B.name || "B"}</button>
                </div>
              </div>
              <div className="fs-specials">
                <span className="fs-sp-title">⭐ Techniques spéciales <small>nom à l'écran, aura, coup final au ralenti</small></span>
                <div className="fs-actions">
                  {ACTIONS.filter((a) => a.special).map((a) => (
                    <button key={a.kind} className="sp" onClick={() => addAction(a.kind)} title={a.hint}>
                      <span>{a.icon}</span>{a.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="fs-actions">
                {ACTIONS.filter((a) => !a.special).map((a) => {
                  const off = missing(a.kind, attacker);
                  return (
                    <button key={a.kind} onClick={() => addAction(a.kind)} className={off ? "off" : ""} title={off ? `${a.hint} (active le pouvoir pour cet effet)` : a.hint}>
                      <span>{a.icon}</span>{a.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 4 · Habillage */}
          <section className="fs-card">
            <h3><b>4</b> Habillage TikTok</h3>
            <div className="fs-row">
              <span>Titre</span>
              <input className="fs-title-input" value={p.title} maxLength={60} onChange={(e) => { setAutoTitle(false); set({ title: e.target.value }); }} />
              <button className="fs-link" onClick={() => { setAutoTitle(true); set({ title: `${A.name} Vs ${B.name}` }); }}>↺ Auto</button>
            </div>
            <div className="fs-row">
              <span>Cadre</span>
              <div className="fs-seg">
                <button className={p.frame === "square" ? "on" : ""} onClick={() => set({ frame: "square" })}>◼ Carré</button>
                <button className={p.frame === "wide" ? "on" : ""} onClick={() => set({ frame: "wide" })}>▬ Large 16:9</button>
              </div>
            </div>
            <div className="fs-row">
              <span>Fluidité</span>
              <div className="fs-seg">
                <button className={fps === 60 ? "on" : ""} onClick={() => set({ fps: 60 })}>60 images/s · très fluide</button>
                <button className={fps === 30 ? "on" : ""} onClick={() => set({ fps: 30 })}>30 images/s · export 2× plus rapide</button>
              </div>
            </div>
            <div className="fs-row">
              <span>Effets</span>
              <label className="fs-check"><input type="checkbox" checked={p.trails} onChange={(e) => set({ trails: e.target.checked })} /> Traînées de vitesse</label>
              <label className="fs-check"><input type="checkbox" checked={p.blood} onChange={(e) => set({ blood: e.target.checked })} /> Éclaboussures rouges</label>
            </div>
            <div className="fs-row">
              <span>Bruitages</span>
              <input type="range" min={0} max={1} step={0.05} value={p.sfxVolume} onChange={(e) => set({ sfxVolume: Number(e.target.value) })} />
              <small>{Math.round(p.sfxVolume * 100)} %</small>
            </div>
            <div className="fs-row">
              <span>Musique</span>
              {p.musicName ? (
                <>
                  <small className="fs-music">🎵 {p.musicName}</small>
                  <button className="fs-link danger" onClick={() => { store("readwrite", (s) => { s.delete(musicKey); }).catch(() => {}); setMusic(null); set({ musicName: "" }); }}>Retirer</button>
                </>
              ) : (
                <label className="fs-upload">＋ Importer une musique<input type="file" accept="audio/*" hidden onChange={(e) => { pickMusic(e.target.files?.[0]); e.target.value = ""; }} /></label>
              )}
            </div>
            {p.musicName && (
              <div className="fs-row">
                <span>Volume musique</span>
                <input type="range" min={0} max={1} step={0.05} value={p.musicVolume} onChange={(e) => set({ musicVolume: Number(e.target.value) })} />
                <small>{Math.round(p.musicVolume * 100)} %</small>
              </div>
            )}
          </section>
        </div>

        {/* Aperçu téléphone */}
        <aside className="fs-right">
          <div className="fs-phone">
            <div className="fs-phone-bg" style={{ transform: `scale(${p.frame === "wide" ? 3.4 : 1.95})` }} dangerouslySetInnerHTML={{ __html: svg }} />
            <div className="fs-phone-box" style={{ aspectRatio: `${box.W} / ${box.H}` }}>
              <div className="fs-phone-title">{p.title}</div>
              <div className="fs-phone-scene" dangerouslySetInnerHTML={{ __html: svg }} />
            </div>
          </div>
          <div className="fs-bar" onPointerDown={(e) => { stop(); const r = e.currentTarget.getBoundingClientRect(); setT(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * total); }}>
            {tl.marks.slice(1).map((m) => <i key={m.index} style={{ left: `${(m.v / (total || 1)) * 100}%` }} />)}
            <b style={{ width: `${(Math.min(t, total) / (total || 1)) * 100}%` }} />
          </div>
          <div className="fs-controls">
            <button className="fs-play" onClick={play} disabled={!p.actions.length}>{playing ? "⏸" : "▶"}</button>
            <span>{Math.min(t, total).toFixed(1)} / {total.toFixed(1)} s</span>
            <button className="fs-link" onClick={() => { stop(); setT(0); }}>⏮ Début</button>
          </div>
          <button className="fs-export" onClick={exportVideo} disabled={Boolean(exporting) || !p.actions.length}>
            {exporting ?? "🎬 Exporter la vidéo"}
          </button>
          <small className="fs-note">MP4 1080 × 1920 · {fps} images/s · son inclus. Garde l'onglet ouvert pendant la fabrication.</small>
          {notice && <p className={notice.startsWith("✓") ? "fs-notice ok" : "fs-notice"}>{notice}</p>}
        </aside>
      </div>
    </div>
  );
}

// Titre blanc avec contour noir, au-dessus de la scène
function drawTitle(c: CanvasRenderingContext2D, text: string, W: number, boxTop: number) {
  if (!text.trim()) return;
  let size = 76;
  c.font = `800 ${size}px Arial, Helvetica, sans-serif`;
  while (c.measureText(text).width > W * 0.92 && size > 30) {
    size -= 2;
    c.font = `800 ${size}px Arial, Helvetica, sans-serif`;
  }
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineJoin = "round";
  c.lineWidth = size * 0.16;
  c.strokeStyle = "#000";
  const y = boxTop - size * 0.25;
  c.strokeText(text, W / 2, y);
  c.fillStyle = "#fff";
  c.fillText(text, W / 2, y);
}

// Filet de sécurité : un message au lieu d'un écran noir
class FightStudio extends Component<Props & { children?: ReactNode }, { error: string }> {
  state = { error: "" };
  static getDerivedStateFromError(e: unknown) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
  render() {
    if (!this.state.error) return <FightStudioInner storageKey={this.props.storageKey} onBack={this.props.onBack} />;
    return (
      <div className="fs">
        <button type="button" className="fs-back" onClick={this.props.onBack}>← Types de vidéo</button>
        <section className="fs-card">
          <h3>⚠️ Le projet n'a pas pu s'ouvrir</h3>
          <p className="fs-empty">Erreur : {this.state.error}</p>
          <div className="fs-row">
            <button className="fs-link" onClick={() => this.setState({ error: "" })}>↻ Réessayer</button>
            <button className="fs-link danger" onClick={() => { try { localStorage.removeItem(this.props.storageKey); } catch { /* rien */ } this.setState({ error: "" }); }}>🗑 Repartir d'un projet neuf</button>
          </div>
        </section>
      </div>
    );
  }
}

export default FightStudio;