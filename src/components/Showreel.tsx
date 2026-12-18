// Accueil : affiche vidéo en carrousel 3D (meilleurs édits), chargement « bobine de film » et chiffres.
// Vidéos et images : public/showreel/ · mots en lettres « dune » : public/dune/.
import { useCallback, useEffect, useRef, useState } from "react";

type Cat = "decoupe" | "guts" | "legendaire";
const CATS: { id: Cat; label: string; color: string; ratio: number }[] = [
  { id: "decoupe", label: "Découpe historique", color: "#3d7fd9", ratio: 770 / 72 },
  { id: "guts", label: "Édit guts", color: "#ff3b30", ratio: 358 / 72 },
  { id: "legendaire", label: "Édit légendaire", color: "#e8b04a", ratio: 630 / 72 },
];
const CLIPS: { file: string; name: string; word: string; wr: number; cat: Cat; time: string }[] = [
  { file: "kaiser-guts", name: "Kaiser", word: "kaiser", wr: 240 / 72, cat: "guts", time: "0:35" },
  { file: "maybach-legendaire", name: "Maybach", word: "maybach", wr: 358 / 72, cat: "legendaire", time: "1:30" },
  { file: "zoro-decoupe", name: "Zoro", word: "zoro", wr: 191 / 72, cat: "decoupe", time: "0:52" },
  { file: "thanos-doom-legendaire", name: "Thanos vs Doom", word: "thanos", wr: 618 / 72, cat: "legendaire", time: "1:11" },
  { file: "asta-guts", name: "Asta", word: "asta", wr: 184 / 72, cat: "guts", time: "0:35" },
  { file: "paul-legendaire", name: "Paul", word: "paul", wr: 172 / 72, cat: "legendaire", time: "1:30" },
  { file: "sas-legendaire", name: "SAS", word: "sas", wr: 129 / 72, cat: "legendaire", time: "1:15" },
];
const BASE = import.meta.env.BASE_URL;
const url = (p: string) => new URL(`${BASE}${p}`, document.baseURI).href;
const dune = (word: string, ratio: number) => ({ "--m": `url("${url(`dune/${word}.svg`)}")`, "--r": String(ratio) }) as React.CSSProperties;
const pad = (n: number) => String(n).padStart(2, "0");
const calm = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/* ---------- Bande courbe (vue de l'intérieur d'un cylindre, comme Audrey Chou Studio) ---------- */
const STEP = 22;          // degrés entre deux vidéos
export function CurvedStrip({ items, rot, active, onPick, vids, step = STEP }: {
  items: typeof CLIPS; rot: number; active: number; onPick?: (i: number) => void; step?: number;
  vids?: React.MutableRefObject<(HTMLVideoElement | null)[]>;
}) {
  return (
    <div className="st-cyl">
      <div className="st-cyl-ring" style={{ transform: `translateZ(var(--persp)) rotateY(${rot}deg)` }}>
        {items.map((c, i) => {
          const a = i * step;
          const rel = (((rot - a) % 360) + 540) % 360 - 180;   // angle vu depuis le centre
          const k = CATS.find((x) => x.id === c.cat)!;
          const hidden = Math.abs(rel) > 78;
          return (
            <button key={c.file + i} className={`st-panel ${i === active ? "on" : ""}`} tabIndex={-1} aria-hidden={hidden}
              style={{ transform: `rotateY(${-a}deg) translateZ(calc(var(--rad) * -1))`, filter: `brightness(${1 - Math.min(0.6, Math.abs(rel) / 110)})`, visibility: hidden ? "hidden" : "visible", "--c": k.color } as React.CSSProperties}
              onClick={() => onPick?.(i)}>
              <video ref={vids ? (el) => { vids.current[i] = el; } : undefined} src={url(`showreel/${c.file}.mp4`)}
                poster={url(`showreel/${c.file}.jpg`)} muted loop playsInline preload={i === active ? "auto" : "none"} />
              <span className="st-tag"><i />{k.label.toUpperCase()} · {c.time}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Intro juste après l'inscription ou la connexion ---------- */
export function IntroReel({ onDone }: { onDone: () => void }) {
  const loop = [...CLIPS, ...CLIPS];   // deux tours de vidéos = un cylindre complet
  const ISTEP = 360 / loop.length;
  const [t, setT] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const vids = useRef<(HTMLVideoElement | null)[]>([]);
  const DUR = 6.5;
  const finish = useCallback(() => { setLeaving(true); setTimeout(onDone, 900); }, [onDone]);
  useEffect(() => {
    if (calm()) { onDone(); return; }
    const t0 = performance.now(); let raf = 0;
    const step = () => {
      const s = (performance.now() - t0) / 1000; setT(s);
      if (s < DUR) raf = requestAnimationFrame(step); else finish();
    };
    raf = requestAnimationFrame(step);
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" || e.key === "Enter") finish(); };
    window.addEventListener("keydown", key);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("keydown", key); };
  }, [finish, onDone]);
  const rot = 40 + t * 11;                                          // la bande tourne doucement
  const front = Math.round(((rot / ISTEP) % loop.length + loop.length) % loop.length) % loop.length;
  const count = Math.min(CLIPS.length, Math.floor(t * 2.2) + 1);    // le compteur monte
  useEffect(() => {
    vids.current.forEach((v, i) => { if (!v) return; if (i === front) v.play().catch(() => {}); else v.pause(); });
  }, [front]);
  const cur = loop[front];
  return (
    <div className={`st-intro ${leaving ? "out" : ""}`} role="dialog" aria-label="Tes meilleurs édits">
      <div className="st-tech" aria-hidden="true" />
      <div className="st-intro-top">
        <div>
          <div className="st-brand">VIRAL STUDIO®</div>
          <ol className="st-index">{CLIPS.map((c) => <li key={c.file}><span className={c.file === cur.file ? "on" : ""}>{c.name}</span></li>)}</ol>
        </div>
        <div className="st-count">{pad(count)} <span>/</span> {pad(CLIPS.length)}</div>
      </div>
      <div className="st-intro-stage" style={{ opacity: Math.min(1, t * 1.6) }}>
        <CurvedStrip items={loop} rot={rot} active={front} vids={vids} step={ISTEP} />
      </div>
      <div className="st-intro-bot">
        <div className="st-works">{count} édits</div>
        <button className="st-skip" onClick={finish}>Passer</button>
      </div>
    </div>
  );
}

/* ---------- Carrousel 3D ---------- */
export default function Showreel() {
  const [filter, setFilter] = useState<Cat | "all">("all");
  const [idx, setIdx] = useState(0);
  const [sound, setSound] = useState(false);
  const [paused, setPaused] = useState(false);
  const list = CLIPS.filter((c) => filter === "all" || c.cat === filter);
  const n = list.length;
  const vids = useRef<(HTMLVideoElement | null)[]>([]);
  const drag = useRef<number | null>(null);
  const go = useCallback((d: number) => setIdx((i) => (((i + d) % n) + n) % n), [n]);

  useEffect(() => {   // défilement automatique
    if (paused || calm() || n < 2) return;
    const t = setInterval(() => go(1), 4500);
    return () => clearInterval(t);
  }, [paused, go, n, idx]);
  useEffect(() => {   // ne lire que la carte devant
    vids.current.forEach((v, i) => {
      if (!v) return;
      if (i === idx) { v.muted = !sound; v.play().catch(() => {}); } else { v.pause(); v.muted = true; }
    });
  }, [idx, sound, filter]);

  const cur = list[idx];
  const cat = CATS.find((k) => k.id === cur?.cat);
  const pick = (f: Cat | "all") => { setFilter(f); setIdx(0); };

  return (
    <section className="st-hero" aria-label="Mes meilleurs édits" aria-roledescription="carrousel"
      onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)}
      onKeyDown={(e) => { if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); }} tabIndex={0}>
      <div className="st-tech" aria-hidden="true" />
      <div className="st-hero-top">
        <div>
          <div className="st-brand">VIRAL STUDIO®</div>
          <ol className="st-index">
            {list.map((c, i) => (
              <li key={c.file}><button className={i === idx ? "on" : ""} onClick={() => setIdx(i)}>{c.name}</button></li>
            ))}
          </ol>
        </div>
        <div className="st-count" aria-live="polite">{pad(idx + 1)} <span>/</span> {pad(n)}</div>
      </div>

      <div className="st-stage"
        onPointerDown={(e) => { drag.current = e.clientX; }}
        onPointerUp={(e) => { const x = drag.current; drag.current = null; if (x !== null && Math.abs(e.clientX - x) > 40) go(e.clientX < x ? 1 : -1); }}>
        <CurvedStrip items={list} rot={idx * STEP} active={idx} vids={vids}
          onPick={(i) => (i === idx ? setSound((s) => !s) : setIdx(i))} />
        <span className="st-sound-hint">{sound ? "SON ● · clique pour couper" : "SON ○ · clique sur la vidéo"}</span>
      </div>

      <div className="st-hero-bot">
        <div>
          <div className="st-works">{n} édits</div>
          {cur && cat && (
            <div className="st-cap" key={cur.file + filter} aria-label={`${cur.name} · ${cat.label}`}>
              <span className="st-dune" style={dune(cur.word, cur.wr)} />
              <span className="st-dune st-dune-sub" style={{ ...dune(cat.id, cat.ratio), color: cat.color }} />
            </div>
          )}
        </div>
        <div className="st-hero-ctrl">
          <div className="st-chips" role="group" aria-label="Filtrer par style">
            <button aria-pressed={filter === "all"} onClick={() => pick("all")}>Tous</button>
            {CATS.map((k) => <button key={k.id} aria-pressed={filter === k.id} onClick={() => pick(k.id)}>{k.label}</button>)}
          </div>
          <div className="st-arrows">
            <button onClick={() => go(-1)} aria-label="Édit précédent">←</button>
            <button onClick={() => go(1)} aria-label="Édit suivant">→</button>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- Chiffres qui montent ---------- */
const STATS = [
  { v: 10, s: "K", l: "abonnés TikTok" },
  { v: 7, s: "", l: "édits phares" },
  { v: 9, s: "", l: "styles d'édit" },
  { v: 11, s: "", l: "marques auto racontées" },
  { v: 60, s: " i/s", l: "export 9:16" },
];
export function StatsRow() {
  const ref = useRef<HTMLDivElement>(null);
  const [p, setP] = useState(() => (calm() ? 1 : 0));
  useEffect(() => {
    const el = ref.current; if (!el || p === 1) return;
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect(); const t0 = performance.now();
      const step = () => { const u = Math.min(1, (performance.now() - t0) / 1400); setP(1 - (1 - u) ** 3); if (u < 1) raf = requestAnimationFrame(step); };
      raf = requestAnimationFrame(step);
    }, { threshold: 0.4 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="st-stats" ref={ref}>
      {STATS.map((s) => (
        <div key={s.l}><b>{Math.round(s.v * p)}{s.s}</b><span>{s.l}</span></div>
      ))}
    </div>
  );
}
