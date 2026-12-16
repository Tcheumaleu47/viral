import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_STYLE, FONTS, PRESETS, buildCues, cueAt, cueText, frameAt, outlinePx, outputSize, retext, shown, splitLines, toASS, type Cue, type SubsStyle, type Word } from "./subsEngine";
import "./subs.css";

// 💬 Sous-titres IA : la voix de la vidéo devient du texte animé, incrusté dans la vidéo.

const LANGS: [string, string][] = [
  ["", "Détection automatique"], ["fr", "Français"], ["en", "Anglais"], ["es", "Espagnol"], ["pt", "Portugais"],
  ["ar", "Arabe"], ["de", "Allemand"], ["it", "Italien"], ["nl", "Néerlandais"], ["tr", "Turc"],
];
const MAX_MB = 500;

interface Props { storageKey: string; onBack: () => void }
type Frame = "original" | "vertical";

function loadStyle(key: string): SubsStyle {
  try {
    const raw = localStorage.getItem(`${key}-style`);
    if (raw) return { ...DEFAULT_STYLE, ...(JSON.parse(raw) as Partial<SubsStyle>) };
  } catch {
    /* réglages illisibles */
  }
  return DEFAULT_STYLE;
}
const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;

// Envoi avec barre de progression (fetch ne donne pas l'avancement d'un envoi)
function upload(url: string, file: File, onProgress: (p: number) => void): Promise<{ status: number; data: Record<string, unknown> }> {
  return new Promise((resolve) => {
    const x = new XMLHttpRequest();
    x.open("POST", url);
    x.setRequestHeader("Content-Type", file.type || "video/mp4");
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    x.onload = () => {
      let data: Record<string, unknown> = {};
      try { data = JSON.parse(x.responseText); } catch { /* réponse vide */ }
      resolve({ status: x.status, data });
    };
    x.onerror = () => resolve({ status: 0, data: { error: "Le serveur ne répond pas. Il est bien lancé (npm run server) ?" } });
    x.send(file);
  });
}

export default function SubsStudio({ storageKey, onBack }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [src, setSrc] = useState("");
  const [meta, setMeta] = useState<{ w: number; h: number; dur: number } | null>(null);
  const [job, setJob] = useState<string | null>(null);
  const [lang, setLang] = useState("");
  const [cues, setCues] = useState<Cue[]>([]);
  const [style, setStyle] = useState<SubsStyle>(() => loadStyle(storageKey));
  const [frame, setFrame] = useState<Frame>("vertical");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const bg = useRef<HTMLVideoElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [boxH, setBoxH] = useState(560);

  useEffect(() => {
    try { localStorage.setItem(`${storageKey}-style`, JSON.stringify(style)); } catch { /* plein */ }
  }, [style, storageKey]);
  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBoxH(el.clientHeight || 560));
    ro.observe(el);
    return () => ro.disconnect();
  }, [src, frame]);

  // lecture : le temps suit la vidéo, image par image
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const loop = () => {
      const v = video.current;
      if (v) {
        setT(v.currentTime);
        if (bg.current && Math.abs(bg.current.currentTime - v.currentTime) > 0.2) bg.current.currentTime = v.currentTime;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const size = meta ? outputSize(meta.w, meta.h, frame) : { W: 1080, H: 1920 };
  const busyNow = Boolean(busy);

  function pick(f?: File | null) {
    if (!f) return;
    if (!f.type.startsWith("video/")) return setNotice("⚠️ Choisis un fichier vidéo (MP4, MOV, WEBM…).");
    if (f.size > MAX_MB * 1024 * 1024) return setNotice(`⚠️ Vidéo trop lourde (${MAX_MB} Mo maximum).`);
    setFile(f);
    setSrc(URL.createObjectURL(f));
    setMeta(null);
    setJob(null);
    setCues([]);
    setT(0);
    setPlaying(false);
    setNotice("");
  }

  async function ensureJob(force = false): Promise<string | null> {
    if (job && !force) return job;
    if (!file) return null;
    setBusy("Envoi de la vidéo… 0 %");
    const r = await upload("/api/subs/upload", file, (p) => setBusy(`Envoi de la vidéo… ${Math.round(p * 100)} %`));
    if (r.status !== 200 || typeof r.data.job !== "string") {
      setNotice("⚠️ " + String(r.data.error || "L'envoi de la vidéo a échoué."));
      return null;
    }
    setJob(r.data.job);
    return r.data.job;
  }

  async function generate() {
    if (!file || busyNow) return;
    setNotice("");
    try {
      let id = await ensureJob();
      if (!id) return;
      setBusy("Transcription de la voix…");
      let r = await fetch(`/api/subs/transcribe?job=${id}&lang=${lang}`, { method: "POST" });
      if (r.status === 404) {
        id = await ensureJob(true);
        if (!id) return;
        setBusy("Transcription de la voix…");
        r = await fetch(`/api/subs/transcribe?job=${id}&lang=${lang}`, { method: "POST" });
      }
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "La transcription a échoué.");
      const words = (d.words || []) as Word[];
      if (!words.length) throw new Error("Aucune parole détectée dans la vidéo.");
      const list = buildCues(words, style.maxWords);
      setCues(list);
      setNotice(`✓ ${list.length} sous-titres créés à partir de ${words.length} mots. Relis le texte, choisis un style, puis exporte.`);
    } catch (e) {
      setNotice("⚠️ " + (e instanceof Error ? e.message : "Erreur."));
    } finally {
      setBusy(null);
    }
  }

  function setWordsPer(n: number) {
    setStyle((s) => ({ ...s, maxWords: n }));
    if (cues.length) setCues(buildCues(cues.flatMap((c) => c.words), n));
  }
  function choosePreset(id: SubsStyle["preset"]) {
    const p = PRESETS.find((x) => x.id === id);
    if (!p) return;
    const next = { ...style, ...p.style, preset: id };
    setStyle(next);
    if (cues.length && next.maxWords !== style.maxWords) setCues(buildCues(cues.flatMap((c) => c.words), next.maxWords));
  }
  const edit = (id: string, text: string) => setCues((cs) => cs.map((c) => (c.id === id ? retext(c, text) : c)));
  const remove = (id: string) => setCues((cs) => cs.filter((c) => c.id !== id));

  function seek(time: number) {
    const v = video.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min(time, (meta?.dur ?? 0) - 0.01));
    if (bg.current) bg.current.currentTime = v.currentTime;
    setT(v.currentTime);
  }
  async function toggle() {
    const v = video.current;
    if (!v) return;
    if (v.paused) {
      await v.play().catch(() => {});
      bg.current?.play().catch(() => {});
      setPlaying(true);
    } else {
      v.pause();
      bg.current?.pause();
      setPlaying(false);
    }
  }

  async function exportVideo() {
    if (!file || !meta || !cues.length || busyNow) return;
    setNotice("");
    video.current?.pause();
    setPlaying(false);
    try {
      const ass = toASS(cues, style, size.W, size.H);
      let id = await ensureJob();
      if (!id) return;
      setBusy("Préparation…");
      const start = (jobId: string) => fetch(`/api/subs/render?job=${jobId}&frame=${frame}`, { method: "POST", headers: { "Content-Type": "text/plain; charset=utf-8" }, body: ass });
      let r = await start(id);
      if (r.status === 404) {
        id = await ensureJob(true);
        if (!id) return;
        r = await start(id);
      }
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "La fabrication n'a pas pu démarrer.");
      // on suit l'avancement de ffmpeg
      for (;;) {
        await new Promise((res) => setTimeout(res, 700));
        const s = await fetch(`/api/subs/status?job=${id}`).then((x) => x.json()).catch(() => ({ state: "error", error: "Le serveur ne répond plus." }));
        if (s.state === "done") break;
        if (s.state === "error") throw new Error(s.error || "La fabrication a échoué.");
        setBusy(`Fabrication de la vidéo… ${Math.round((s.progress || 0) * 100)} %`);
      }
      setBusy("Téléchargement…");
      const out = await fetch(`/api/subs/result?job=${id}`);
      if (!out.ok) throw new Error("La vidéo n'a pas pu être récupérée.");
      const blob = await out.blob();
      const base = file.name.replace(/\.[^.]+$/, "").replace(/[^\p{L}\p{N} _-]/gu, "").slice(0, 50) || "video";
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${base}-sous-titres.mp4`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
      setNotice(`✓ Vidéo sous-titrée téléchargée (${size.W} × ${size.H}).`);
    } catch (e) {
      setNotice("⚠️ " + (e instanceof Error ? e.message : "L'export a échoué."));
    } finally {
      setBusy(null);
    }
  }

  // ---------- Aperçu du sous-titre en cours (mêmes calculs que la vidéo finale) ----------
  const overlay = useMemo(() => {
    const cue = cueAt(cues, t);
    if (!cue || !cue.words.length) return null;
    const k = boxH / size.H;
    const fsPx = (style.size / 100) * size.H * k;
    const ol = outlinePx(style, size.H) * k;
    const { active, visible, pop } = frameAt(cue, t, style);
    const texts = cue.words.map((w) => shown(w.text, style));
    const rows = splitLines(texts, style, size.W, size.H);
    const hl = style.preset === "karaoke" || style.preset === "pop" || style.preset === "neon";
    return (
      <div
        className={`subs-line p-${style.preset}`}
        style={{
          top: `${style.pos * 100}%`, fontFamily: `"${FONTS[style.font].family}", Impact, sans-serif`, fontSize: fsPx, color: style.color,
          ["--ol" as string]: `${(ol * 2).toFixed(1)}px`, ["--olc" as string]: style.preset === "box" ? "transparent" : style.outline,
          ["--pad" as string]: `${ol.toFixed(1)}px`, ["--glow" as string]: style.highlight,
        }}
      >
        {rows.map((row, r) => {
          const vis = row.filter((i) => i < visible);
          if (!vis.length) return null;
          return (
            <div key={r} className="subs-row">
              {vis.map((i, n) => (
                <span key={i}>
                  {n > 0 && " "}
                  <span className="subs-word" style={hl && i === active ? { color: style.highlight, transform: `scale(${1 + 0.18 * pop})` } : undefined}>{texts[i]}</span>
                </span>
              ))}
            </div>
          );
        })}
      </div>
    );
  }, [cues, t, style, boxH, size.W, size.H]);

  const current = cueAt(cues, t)?.id;

  return (
    <div className="ss">
      <button type="button" className="ss-back" onClick={() => { video.current?.pause(); onBack(); }}>← Types de vidéo</button>
      <header className="ss-head">
        <span className="ss-logo">💬</span>
        <div>
          <h2>Sous-titres IA</h2>
          <p>Importe ta vidéo : la voix devient des sous-titres animés, comme sur TikTok. Tu relis, tu choisis le style, tu exportes.</p>
        </div>
      </header>

      <div className="ss-grid">
        <div className="ss-left">
          {/* 1 · Vidéo */}
          <section className="ss-card">
            <h3><b>1</b> Ta vidéo</h3>
            <label
              className={`ss-drop${dragOver ? " over" : ""}${file ? " has" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => { e.preventDefault(); setDragOver(false); pick(e.dataTransfer.files?.[0]); }}
            >
              <input type="file" accept="video/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
              {file ? (
                <>
                  <span className="ss-drop-icon">🎞️</span>
                  <span><b>{file.name}</b><small>{(file.size / 1024 / 1024).toFixed(1)} Mo{meta ? ` · ${clock(meta.dur)} · ${meta.w} × ${meta.h}` : ""} · cliquer pour changer</small></span>
                </>
              ) : (
                <>
                  <span className="ss-drop-icon">⬆️</span>
                  <span><b>Glisse ta vidéo ici ou clique pour la choisir</b><small>MP4, MOV ou WEBM · 10 minutes et {MAX_MB} Mo maximum</small></span>
                </>
              )}
            </label>
          </section>

          {/* 2 · Transcription */}
          <section className="ss-card">
            <h3><b>2</b> Transcription de la voix</h3>
            <div className="ss-row">
              <span>Langue parlée</span>
              <select value={lang} onChange={(e) => setLang(e.target.value)}>
                {LANGS.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
              </select>
            </div>
            <button className="ss-big" onClick={generate} disabled={!file || busyNow}>✨ {cues.length ? "Refaire les sous-titres" : "Générer les sous-titres"}</button>
          </section>

          {/* 3 · Style */}
          <section className="ss-card">
            <h3><b>3</b> Le style</h3>
            <div className="ss-presets">
              {PRESETS.map((p) => (
                <button key={p.id} className={`ss-preset${style.preset === p.id ? " on" : ""}`} onClick={() => choosePreset(p.id)} title={p.hint}>
                  <span className={`ss-sample p-${p.id}`} style={{ fontFamily: `"${FONTS[p.style.font ?? "montserrat"].family}", Impact, sans-serif`, color: p.style.color, ["--olc" as string]: p.id === "box" ? "transparent" : p.style.outline, ["--glow" as string]: p.style.highlight }}>
                    {p.style.upper ? "LE " : "Le "}<span style={p.id === "classic" || p.id === "box" ? undefined : { color: p.style.highlight }}>{p.style.upper ? "MYSTÈRE" : "mystère"}</span>
                  </span>
                  <span className="ss-preset-name">{p.label}</span>
                </button>
              ))}
            </div>
            <div className="ss-row">
              <span>Mots à la fois</span>
              <div className="ss-chips">{[1, 2, 3, 4].map((n) => <button key={n} className={style.maxWords === n ? "on" : ""} onClick={() => setWordsPer(n)}>{n}</button>)}</div>
            </div>
            <div className="ss-row">
              <span>Police</span>
              <div className="ss-chips">
                {(Object.keys(FONTS) as (keyof typeof FONTS)[]).map((f) => <button key={f} className={style.font === f ? "on" : ""} style={{ fontFamily: `"${FONTS[f].family}"` }} onClick={() => setStyle({ ...style, font: f })}>{FONTS[f].label}</button>)}
              </div>
              <label className="ss-check"><input type="checkbox" checked={style.upper} onChange={(e) => setStyle({ ...style, upper: e.target.checked })} /> MAJUSCULES</label>
            </div>
            <div className="ss-row">
              <span>Taille</span>
              <input type="range" min={3} max={9} step={0.1} value={style.size} onChange={(e) => setStyle({ ...style, size: Number(e.target.value) })} />
              <small>{style.size.toFixed(1)}</small>
            </div>
            <div className="ss-row">
              <span>Position</span>
              <input type="range" min={0.12} max={0.9} step={0.01} value={style.pos} onChange={(e) => setStyle({ ...style, pos: Number(e.target.value) })} />
              <small>{style.pos < 0.35 ? "en haut" : style.pos < 0.6 ? "au milieu" : "en bas"}</small>
            </div>
            <div className="ss-colors">
              <label>Texte<input type="color" value={style.color} onChange={(e) => setStyle({ ...style, color: e.target.value })} /></label>
              {style.preset !== "classic" && style.preset !== "box" && <label>Mot prononcé<input type="color" value={style.highlight} onChange={(e) => setStyle({ ...style, highlight: e.target.value })} /></label>}
              {style.preset !== "box" && <label>Contour<input type="color" value={style.outline} onChange={(e) => setStyle({ ...style, outline: e.target.value })} /></label>}
            </div>
          </section>

          {/* 4 · Texte */}
          <section className="ss-card">
            <h3><b>4</b> Le texte <small>{cues.length ? `${cues.length} sous-titres · clique sur un temps pour y aller` : "apparaît après la transcription"}</small></h3>
            <div className="ss-cues">
              {cues.map((c) => (
                <div key={c.id} className={`ss-cue${c.id === current ? " live" : ""}`}>
                  <button className="ss-time" onClick={() => seek(c.start + 0.01)}>{clock(c.start)}</button>
                  <input value={cueText(c)} onChange={(e) => edit(c.id, e.target.value)} aria-label="Texte du sous-titre" />
                  <button className="ss-del" onClick={() => remove(c.id)} aria-label="Supprimer ce sous-titre">✕</button>
                </div>
              ))}
              {!cues.length && <p className="ss-empty">Importe une vidéo puis clique sur « Générer les sous-titres ».</p>}
            </div>
          </section>
        </div>

        {/* Aperçu */}
        <aside className="ss-right">
          <div className="ss-seg">
            <button className={frame === "vertical" ? "on" : ""} onClick={() => setFrame("vertical")}>📱 TikTok 9:16</button>
            <button className={frame === "original" ? "on" : ""} onClick={() => setFrame("original")}>🎞️ Format d'origine</button>
          </div>
          <div className={`ss-stage ${frame}`} ref={box} style={{ aspectRatio: `${size.W} / ${size.H}` }}>
            {src ? (
              <>
                {frame === "vertical" && <video ref={bg} className="ss-bg" src={src} muted playsInline aria-hidden="true" />}
                <video
                  ref={video}
                  className="ss-video"
                  src={src}
                  playsInline
                  onLoadedMetadata={(e) => {
                    const v = e.currentTarget;
                    setMeta({ w: v.videoWidth, h: v.videoHeight, dur: v.duration });
                    if (v.duration > 600) setNotice("⚠️ Vidéo trop longue : 10 minutes maximum.");
                  }}
                  onEnded={() => { setPlaying(false); bg.current?.pause(); }}
                  onSeeked={(e) => setT(e.currentTarget.currentTime)}
                />
                {overlay}
              </>
            ) : (
              <div className="ss-placeholder">L'aperçu de ta vidéo s'affichera ici</div>
            )}
          </div>
          <div className="ss-bar" onPointerDown={(e) => { const r = e.currentTarget.getBoundingClientRect(); seek(((e.clientX - r.left) / r.width) * (meta?.dur ?? 0)); }}>
            {cues.map((c) => <i key={c.id} style={{ left: `${(c.start / (meta?.dur || 1)) * 100}%`, width: `${((c.end - c.start) / (meta?.dur || 1)) * 100}%` }} />)}
            <b style={{ left: `${(t / (meta?.dur || 1)) * 100}%` }} />
          </div>
          <div className="ss-controls">
            <button className="ss-play" onClick={toggle} disabled={!src}>{playing ? "⏸" : "▶"}</button>
            <span>{clock(t)} / {clock(meta?.dur ?? 0)}</span>
          </div>
          <button className="ss-export" onClick={exportVideo} disabled={!cues.length || busyNow}>{busy ?? "🎬 Exporter la vidéo sous-titrée"}</button>
          <small className="ss-note">{frame === "vertical" ? "MP4 1080 × 1920 · fond flouté si ta vidéo n'est pas verticale" : `MP4 ${size.W} × ${size.H} · comme ta vidéo`} · son d'origine conservé</small>
          {busy && !busy.startsWith("Fabrication") && <p className="ss-notice">{busy}</p>}
          {notice && <p className={notice.startsWith("✓") ? "ss-notice ok" : "ss-notice"}>{notice}</p>}
        </aside>
      </div>
    </div>
  );
}