import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as RPointerEvent } from "react";
import {
  EASES, PRESETS, TEMPLATES, TRACKS, applyPreset, changeValue, makeTemplate, newAssetObject, newObject, renderSvg, setKey, stateAt, uid, valueAt,
  type Ease, type Kind, type Track, type VObj, type VectorAnim,
} from "./vectorEngine";
import { ASSETS, ASSET_CATS } from "./vectorAssets";
import "./vectorStudio.css";

type Tool = "select" | Kind;
type Drag =
  | { mode: "move"; id: string; sx: number; sy: number; ox: number; oy: number }
  | { mode: "resize"; id: string; sx: number; sy: number; ow: number; oh: number; ratio: boolean }
  | { mode: "rotate"; id: string; cx: number; cy: number }
  | { mode: "create"; kind: Kind; sx: number; sy: number; x: number; y: number }
  | { mode: "pen"; pts: [number, number][] }
  | { mode: "key"; id: string; track: Track; from: number; startX: number; pxPerSec: number }
  | null;

const TOOLS: { id: Tool; icon: string; label: string; key: string }[] = [
  { id: "select", icon: "🖱️", label: "Sélection", key: "v" },
  { id: "rect", icon: "▭", label: "Rectangle", key: "r" },
  { id: "ellipse", icon: "◯", label: "Cercle", key: "e" },
  { id: "star", icon: "☆", label: "Étoile", key: "s" },
  { id: "polygon", icon: "⬡", label: "Polygone", key: "g" },
  { id: "line", icon: "╱", label: "Ligne", key: "l" },
  { id: "arrow", icon: "➜", label: "Flèche", key: "a" },
  { id: "text", icon: "T", label: "Texte", key: "t" },
  { id: "path", icon: "✏️", label: "Crayon", key: "p" },
  { id: "heart", icon: "♥", label: "Cœur", key: "" },
  { id: "bolt", icon: "⚡", label: "Éclair", key: "" },
  { id: "bubble", icon: "💬", label: "Bulle", key: "" },
  { id: "person", icon: "🧍", label: "Personnage", key: "h" },
  { id: "check", icon: "✔", label: "Coche", key: "" },
  { id: "cross", icon: "✖", label: "Croix", key: "" },
];

const FONTS = ["Arial Black, Arial, sans-serif", "Impact, sans-serif", "Arial, sans-serif", "Georgia, serif", "Trebuchet MS, sans-serif", "Verdana, sans-serif", "Courier New, monospace", "Comic Sans MS, cursive"];
const SWATCHES = ["#ffffff", "#000000", "#ff3b5c", "#ff9a3c", "#ffd23f", "#2ecc71", "#35d6b0", "#3fa9ff", "#7c5cf5", "#ff4fd8"];
const MOODS = [["happy", "😊 Content"], ["neutral", "😐 Neutre"], ["sad", "😢 Triste"], ["surprised", "😮 Surpris"], ["angry", "😠 Fâché"]];
const HAIRS = [["short", "Courts"], ["long", "Longs"], ["spiky", "En pics"], ["bun", "Chignon"], ["none", "Chauve"]];
const SKINS = ["#ffe0c4", "#f5c9a0", "#e0a878", "#b97a4f", "#8a5634", "#5c3a21"];

interface Props {
  W: number;
  H: number;
  initial: VectorAnim;
  onSave: (anim: VectorAnim) => void;
  onClose: () => void;
}

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

// Taille affichée d'un objet (pour le cadre de sélection)
function boxOf(o: VObj, t: number) {
  const s = stateAt(o, t);
  const w = o.kind === "text" ? Math.max(...(o.text || "Texte").split("\n").map((l) => l.length), 1) * o.h * 0.72 : o.w;
  const h = o.kind === "text" ? o.h * 1.1 * Math.max(1, (o.text || "").split("\n").length) : Math.max(o.h, 20);
  return { s, w: w * s.scale * s.scaleX, h: h * s.scale * s.scaleY };
}

function VectorStudio({ W, H, initial, onSave, onClose }: Props) {
  const [doc, setDoc] = useState<VectorAnim>(initial);
  const past = useRef<VectorAnim[]>([]);
  const future = useRef<VectorAnim[]>([]);
  const [, bump] = useState(0);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loopPreview, setLoopPreview] = useState(true);
  const [tool, setTool] = useState<Tool>("select");
  const [selId, setSelId] = useState<string | null>(initial.objects[initial.objects.length - 1]?.id ?? null);
  const [selKey, setSelKey] = useState<{ id: string; track: Track; t: number } | null>(null);
  const [color, setColor] = useState("#7c5cf5");
  const [stageBg, setStageBg] = useState<"checker" | "dark" | "light">("checker");
  const [drag, setDrag] = useState<Drag>(null);
  const [guides, setGuides] = useState<{ v: boolean; h: boolean }>({ v: false, h: false });
  const [dirty, setDirty] = useState(false);
  const [lib, setLib] = useState<string | null>(null); // bibliothèque ouverte (catégorie)
  const overlayRef = useRef<SVGSVGElement>(null);
  const laneRef = useRef<HTMLDivElement>(null);
  const docRef = useRef(doc);
  docRef.current = doc;

  const sel = doc.objects.find((o) => o.id === selId) ?? null;
  const svg = useMemo(() => renderSvg(doc, t, W, H, { ids: true }), [doc, t, W, H]);

  // ---------- Historique (annuler / rétablir) ----------
  function commit(next: VectorAnim) {
    past.current.push(docRef.current);
    if (past.current.length > 120) past.current.shift();
    future.current = [];
    setDoc(next);
    setDirty(true);
  }
  function snapshot() {
    past.current.push(docRef.current);
    future.current = [];
    setDirty(true);
  }
  function undo() {
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(docRef.current);
    setDoc(prev);
    bump((n) => n + 1);
  }
  function redo() {
    const next = future.current.pop();
    if (!next) return;
    past.current.push(docRef.current);
    setDoc(next);
    bump((n) => n + 1);
  }
  const updateObj = (id: string, fn: (o: VObj) => VObj, record = true) => {
    const next = { ...docRef.current, objects: docRef.current.objects.map((o) => (o.id === id ? fn(o) : o)) };
    if (record) commit(next);
    else setDoc(next);
  };

  // ---------- Lecture ----------
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setT((cur) => {
        const d = docRef.current.duration;
        let n = cur + dt;
        if (n >= d) {
          if (loopPreview) n = n % d;
          else {
            setPlaying(false);
            return d;
          }
        }
        return n;
      });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, loopPreview]);

  // ---------- Clavier ----------
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (target.closest("input, textarea, select")) return;
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (ctrl && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); return; }
      if (ctrl && e.key.toLowerCase() === "d") { e.preventDefault(); duplicate(); return; }
      if (e.key === " ") { e.preventDefault(); setPlaying((p) => !p); return; }
      if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); if (selKey) removeKey(); else removeSelected(); return; }
      if (e.key === "Escape") { setSelId(null); setSelKey(null); setTool("select"); return; }
      if (e.key.startsWith("Arrow") && selId) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const o = docRef.current.objects.find((x) => x.id === selId);
        if (!o) return;
        const s = stateAt(o, t);
        if (e.key === "ArrowLeft") updateObj(selId, (x) => changeValue(x, "x", t, s.x - step));
        if (e.key === "ArrowRight") updateObj(selId, (x) => changeValue(x, "x", t, s.x + step));
        if (e.key === "ArrowUp") updateObj(selId, (x) => changeValue(x, "y", t, s.y - step));
        if (e.key === "ArrowDown") updateObj(selId, (x) => changeValue(x, "y", t, s.y + step));
        return;
      }
      if (!ctrl) {
        const found = TOOLS.find((tl) => tl.key && tl.key === e.key.toLowerCase());
        if (found) setTool(found.id);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ---------- Scène : coordonnées ----------
  function toDoc(e: { clientX: number; clientY: number }) {
    const r = overlayRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  }
  const pxUnit = () => {
    const r = overlayRef.current?.getBoundingClientRect();
    return r && r.width ? W / r.width : 1;
  };

  function hitTest(e: { clientX: number; clientY: number }) {
    for (const el of document.elementsFromPoint(e.clientX, e.clientY)) {
      const g = (el as Element).closest?.("[data-id]");
      if (g) {
        const id = g.getAttribute("data-id");
        const o = docRef.current.objects.find((x) => x.id === id);
        if (o && !o.locked) return o;
      }
    }
    return null;
  }

  function onStageDown(e: RPointerEvent<SVGSVGElement>) {
    if (e.button !== 0) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setPlaying(false);
    const p = toDoc(e);
    const handle = (e.target as Element).getAttribute?.("data-handle");
    if (handle && sel) {
      snapshot();
      if (handle === "rotate") {
        const s = stateAt(sel, t);
        setDrag({ mode: "rotate", id: sel.id, cx: s.x, cy: s.y });
      } else setDrag({ mode: "resize", id: sel.id, sx: p.x, sy: p.y, ow: sel.w, oh: sel.h, ratio: e.shiftKey || sel.kind === "text" });
      return;
    }
    if (tool === "select") {
      const o = hitTest(e);
      setSelKey(null);
      if (o) {
        setSelId(o.id);
        snapshot();
        const s = stateAt(o, t);
        setDrag({ mode: "move", id: o.id, sx: p.x, sy: p.y, ox: s.x, oy: s.y });
      } else setSelId(null);
      return;
    }
    if (tool === "path") {
      setDrag({ mode: "pen", pts: [[p.x, p.y]] });
      return;
    }
    if (tool === "text") {
      const o = { ...newObject("text", p.x, p.y, 400, Math.round(Math.min(W, H) * 0.08)), base: { ...newObject("text", p.x, p.y, 1, 1).base, fill: color === "#7c5cf5" ? "#ffffff" : color } };
      commit({ ...docRef.current, objects: [...docRef.current.objects, o] });
      setSelId(o.id);
      setTool("select");
      return;
    }
    setDrag({ mode: "create", kind: tool, sx: p.x, sy: p.y, x: p.x, y: p.y });
  }

  function onStageMove(e: RPointerEvent<SVGSVGElement>) {
    if (!drag) return;
    const p = toDoc(e);
    if (drag.mode === "move") {
      let nx = drag.ox + (p.x - drag.sx);
      let ny = drag.oy + (p.y - drag.sy);
      if (e.shiftKey) {
        if (Math.abs(p.x - drag.sx) > Math.abs(p.y - drag.sy)) ny = drag.oy;
        else nx = drag.ox;
      }
      const snap = 14 * pxUnit();
      const v = Math.abs(nx - W / 2) < snap, h = Math.abs(ny - H / 2) < snap;
      if (v) nx = W / 2;
      if (h) ny = H / 2;
      setGuides({ v, h });
      updateObj(drag.id, (o) => changeValue(changeValue(o, "x", t, round(nx, 1)), "y", t, round(ny, 1)), false);
    } else if (drag.mode === "resize") {
      const o = docRef.current.objects.find((x) => x.id === drag.id);
      if (!o) return;
      const s = stateAt(o, t);
      const k = s.scale || 1;
      let w = Math.max(6, drag.ow + ((p.x - drag.sx) * 2) / k / (s.scaleX || 1));
      let h = Math.max(o.kind === "line" ? 0 : 6, drag.oh + ((p.y - drag.sy) * 2) / k / (s.scaleY || 1));
      if (drag.ratio) {
        const f = Math.max(w / drag.ow, drag.oh ? h / drag.oh : 0);
        w = drag.ow * f;
        h = drag.oh * f;
      }
      updateObj(drag.id, (x) => ({ ...x, w: round(w, 1), h: round(h, 1) }), false);
    } else if (drag.mode === "rotate") {
      let a = (Math.atan2(p.y - drag.cy, p.x - drag.cx) * 180) / Math.PI + 90;
      if (e.shiftKey) a = Math.round(a / 15) * 15;
      updateObj(drag.id, (o) => changeValue(o, "rotate", t, round(a, 1)), false);
    } else if (drag.mode === "create") {
      setDrag({ ...drag, x: p.x, y: p.y });
    } else if (drag.mode === "pen") {
      const last = drag.pts[drag.pts.length - 1];
      if (Math.hypot(p.x - last[0], p.y - last[1]) > 4 * pxUnit()) setDrag({ ...drag, pts: [...drag.pts, [p.x, p.y]] });
    }
  }

  function onStageUp() {
    if (!drag) return;
    if (drag.mode === "create") {
      let w = Math.abs(drag.x - drag.sx), h = Math.abs(drag.y - drag.sy);
      let cx = (drag.x + drag.sx) / 2, cy = (drag.y + drag.sy) / 2;
      const S = Math.min(W, H);
      if (w < 12 && h < 12) {
        w = S * 0.3;
        h = drag.kind === "line" || drag.kind === "arrow" ? S * 0.12 : drag.kind === "person" ? S * 0.5 : S * 0.3;
        if (drag.kind === "person") w = h * 0.5;
        cx = drag.sx;
        cy = drag.sy;
      }
      if (drag.kind === "line") h = 0;
      const o = newObject(drag.kind, round(cx, 1), round(cy, 1), round(w, 1), round(h, 1), color);
      commit({ ...docRef.current, objects: [...docRef.current.objects, o] });
      setSelId(o.id);
      setTool("select");
    } else if (drag.mode === "pen" && drag.pts.length > 2) {
      const xs = drag.pts.map((q) => q[0]), ys = drag.pts.map((q) => q[1]);
      const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
      const w = Math.max(10, maxX - minX), h = Math.max(10, maxY - minY);
      const nx = (x: number) => round(((x - minX) / w) * 100 - 50, 1);
      const ny = (y: number) => round(((y - minY) / h) * 100 - 50, 1);
      // Tracé lissé (courbes entre les milieux des points)
      const P = drag.pts;
      let d = `M${nx(P[0][0])} ${ny(P[0][1])}`;
      for (let i = 1; i < P.length - 1; i++) {
        const mx = (P[i][0] + P[i + 1][0]) / 2, my = (P[i][1] + P[i + 1][1]) / 2;
        d += ` Q${nx(P[i][0])} ${ny(P[i][1])} ${nx(mx)} ${ny(my)}`;
      }
      d += ` L${nx(P[P.length - 1][0])} ${ny(P[P.length - 1][1])}`;
      const o = { ...newObject("path", round(minX + w / 2, 1), round(minY + h / 2, 1), round(w, 1), round(h, 1), color), d, stroke: color, strokeW: 18 };
      commit({ ...docRef.current, objects: [...docRef.current.objects, o] });
      setSelId(o.id);
    }
    setDrag(null);
    setGuides({ v: false, h: false });
  }

  function addAsset(id: string) {
    const o = newAssetObject(id, W / 2, H / 2, Math.min(W, H) * 0.35);
    if (!o) return;
    commit({ ...docRef.current, objects: [...docRef.current.objects, o] });
    setSelId(o.id);
    setTool("select");
    setLib(null);
  }

  // ---------- Actions sur les objets ----------
  function removeSelected() {
    if (!selId) return;
    commit({ ...docRef.current, objects: docRef.current.objects.filter((o) => o.id !== selId) });
    setSelId(null);
  }
  function duplicate() {
    if (!sel) return;
    const copy: VObj = { ...structuredClone(sel), id: uid(), name: sel.name + " (copie)" };
    const s = stateAt(copy, t);
    const moved = changeValue(changeValue(copy, "x", t, s.x + 40), "y", t, s.y + 40);
    commit({ ...docRef.current, objects: [...docRef.current.objects, moved] });
    setSelId(moved.id);
  }
  function reorder(dir: 1 | -1 | "top" | "bottom") {
    if (!sel) return;
    const list = docRef.current.objects.filter((o) => o.id !== sel.id);
    const i = docRef.current.objects.findIndex((o) => o.id === sel.id);
    const at = dir === "top" ? list.length : dir === "bottom" ? 0 : Math.min(list.length, Math.max(0, i + dir));
    list.splice(at, 0, sel);
    commit({ ...docRef.current, objects: list });
  }
  function toggleKey(track: Track) {
    if (!sel) return;
    const keys = sel.tracks[track] ?? [];
    const here = keys.find((k) => Math.abs(k.t - t) < 0.005);
    if (here) {
      const rest = keys.filter((k) => k !== here);
      updateObj(sel.id, (o) => ({ ...o, base: rest.length ? o.base : { ...o.base, [track]: here.v }, tracks: { ...o.tracks, [track]: rest } }));
    } else updateObj(sel.id, (o) => setKey(o, track, t, valueAt(o, track, t)));
  }
  function removeKey() {
    if (!selKey) return;
    updateObj(selKey.id, (o) => {
      const keys = (o.tracks[selKey.track] ?? []).filter((k) => Math.abs(k.t - selKey.t) > 0.005);
      const gone = (o.tracks[selKey.track] ?? []).find((k) => Math.abs(k.t - selKey.t) <= 0.005);
      return { ...o, base: keys.length || !gone ? o.base : { ...o.base, [selKey.track]: gone.v }, tracks: { ...o.tracks, [selKey.track]: keys } };
    });
    setSelKey(null);
  }
  function editKey(change: Partial<{ t: number; v: number | string; ease: Ease }>) {
    if (!selKey) return;
    updateObj(selKey.id, (o) => {
      const keys = (o.tracks[selKey.track] ?? []).map((k) => (Math.abs(k.t - selKey.t) < 0.005 ? { ...k, ...change } : k)).sort((a, b) => a.t - b.t);
      return { ...o, tracks: { ...o.tracks, [selKey.track]: keys } };
    });
    if (change.t !== undefined) setSelKey({ ...selKey, t: change.t });
  }

  // ---------- Timeline : déplacer une image clé ----------
  function onKeyDown(e: RPointerEvent, id: string, track: Track, kt: number) {
    e.stopPropagation();
    const lane = laneRef.current;
    if (!lane) return;
    setSelId(id);
    setSelKey({ id, track, t: kt });
    setT(kt);
    snapshot();
    setDrag({ mode: "key", id, track, from: kt, startX: e.clientX, pxPerSec: lane.getBoundingClientRect().width / docRef.current.duration });
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  }
  function onKeyMove(e: RPointerEvent) {
    if (!drag || drag.mode !== "key") return;
    const nt = Math.min(docRef.current.duration, Math.max(0, round(drag.from + (e.clientX - drag.startX) / drag.pxPerSec, 2)));
    const snapped = Math.round(nt * 20) / 20; // aimant tous les 0,05 s
    updateObj(drag.id, (o) => {
      const keys = (o.tracks[drag.track] ?? []).map((k) => (Math.abs(k.t - (selKey?.t ?? drag.from)) < 0.005 ? { ...k, t: snapped } : k)).sort((a, b) => a.t - b.t);
      return { ...o, tracks: { ...o.tracks, [drag.track]: keys } };
    }, false);
    setSelKey({ id: drag.id, track: drag.track, t: snapped });
    setT(snapped);
  }
  function scrub(e: { clientX: number }) {
    const lane = laneRef.current;
    if (!lane) return;
    const r = lane.getBoundingClientRect();
    setT(round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * doc.duration, 2));
  }

  function exportSvg() {
    const blob = new Blob([renderSvg(doc, t, W, H)], { type: "image/svg+xml" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${doc.name || "animation"}-${t.toFixed(2)}s.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function close() {
    if (dirty && !window.confirm("Fermer sans enregistrer tes changements ?")) return;
    onClose();
  }

  // ---------- Cadre de sélection ----------
  const unit = pxUnit();
  let selection = null;
  if (sel && !sel.hidden) {
    const { s, w, h } = boxOf(sel, t);
    const hs = 9 * unit;
    selection = (
      <g transform={`translate(${s.x} ${s.y}) rotate(${s.rotate})`}>
        <rect x={-w / 2} y={-h / 2} width={w} height={h} fill="none" stroke="#35d6b0" strokeWidth={2 * unit} strokeDasharray={`${6 * unit} ${4 * unit}`} />
        <line x1={0} y1={-h / 2} x2={0} y2={-h / 2 - 34 * unit} stroke="#35d6b0" strokeWidth={2 * unit} />
        <circle data-handle="rotate" cx={0} cy={-h / 2 - 34 * unit} r={hs} fill="#fff" stroke="#35d6b0" strokeWidth={2 * unit} style={{ cursor: "grab" }} />
        <rect data-handle="resize" x={w / 2 - hs} y={h / 2 - hs} width={hs * 2} height={hs * 2} fill="#fff" stroke="#35d6b0" strokeWidth={2 * unit} style={{ cursor: "nwse-resize" }} />
      </g>
    );
  }
  let preview = null;
  if (drag?.mode === "create") {
    preview = <rect x={Math.min(drag.sx, drag.x)} y={Math.min(drag.sy, drag.y)} width={Math.abs(drag.x - drag.sx)} height={Math.abs(drag.y - drag.sy)} fill="rgba(124,92,245,0.15)" stroke="#7c5cf5" strokeWidth={2 * unit} strokeDasharray={`${6 * unit}`} />;
  } else if (drag?.mode === "pen") {
    preview = <polyline points={drag.pts.map((q) => q.join(",")).join(" ")} fill="none" stroke={color} strokeWidth={18} strokeLinecap="round" strokeLinejoin="round" />;
  }

  // ---------- Timeline ----------
  const ticks = [];
  for (let s = 0; s <= doc.duration + 0.001; s += doc.duration > 8 ? 1 : 0.5) ticks.push(round(s, 2));
  const pct = (time: number) => `${(time / doc.duration) * 100}%`;
  const ordered = [...doc.objects].reverse(); // calque du dessus en premier
  const activeKey = selKey && sel ? (sel.tracks[selKey.track] ?? []).find((k) => Math.abs(k.t - selKey.t) < 0.005) : null;

  return (
    <div className="vs" role="dialog" aria-label="Studio d'animation vectorielle">
      {/* Barre du haut */}
      <header className="vs-top">
        <strong className="vs-logo">✦ Studio vectoriel</strong>
        <input className="vs-name" value={doc.name} onChange={(e) => commit({ ...doc, name: e.target.value })} aria-label="Nom de l'animation" />
        <div className="vs-top-actions">
          <button onClick={undo} disabled={!past.current.length} title="Annuler (Ctrl+Z)">↶</button>
          <button onClick={redo} disabled={!future.current.length} title="Rétablir (Ctrl+Y)">↷</button>
          <select value="" onChange={(e) => { if (e.target.value) { const tp = makeTemplate(e.target.value, W, H); commit({ ...doc, objects: [...doc.objects, ...tp.objects] }); setSelId(tp.objects[0]?.id ?? null); } }} aria-label="Ajouter un modèle">
            <option value="">✨ Ajouter un modèle…</option>
            {TEMPLATES.map((tp) => <option key={tp.id} value={tp.id}>{tp.label}</option>)}
          </select>
          <button onClick={exportSvg} title="Télécharger l'image affichée en SVG">⬇ SVG</button>
          <button className="vs-ghost" onClick={close}>Fermer</button>
          <button className="vs-primary" onClick={() => { onSave(doc); setDirty(false); }}>✓ Enregistrer</button>
        </div>
      </header>

      <div className="vs-body">
        {/* Outils */}
        <nav className="vs-tools" aria-label="Outils">
          {TOOLS.map((tl) => (
            <button key={tl.id} className={tool === tl.id ? "on" : ""} onClick={() => setTool(tl.id)} title={`${tl.label}${tl.key ? ` (${tl.key.toUpperCase()})` : ""}`}>
              <span>{tl.icon}</span>
            </button>
          ))}
          <button className={`vs-lib-btn${lib ? " on" : ""}`} onClick={() => setLib(lib ? null : "decor")} title="Bibliothèque de dessins">📚</button>
          <div className="vs-swatch-pick" title="Couleur des nouvelles formes">
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Couleur des nouvelles formes" />
          </div>
        </nav>

        {lib && (
          <div className="vs-lib">
            <div className="vs-lib-head">
              <strong>📚 Bibliothèque</strong>
              <button onClick={() => setLib(null)}>Fermer</button>
            </div>
            <div className="vs-lib-tabs">
              {ASSET_CATS.map((c) => <button key={c.id} className={lib === c.id ? "on" : ""} onClick={() => setLib(c.id)}>{c.label}</button>)}
            </div>
            <div className="vs-lib-grid">
              {ASSETS.filter((a) => a.cat === lib).map((a) => (
                <button key={a.id} onClick={() => addAsset(a.id)} title={`Ajouter : ${a.label}`}>
                  <span dangerouslySetInnerHTML={{ __html: `<svg viewBox="-55 -55 110 110">${a.svg(a.color)}</svg>` }} />
                  {a.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Scène */}
        <main className="vs-center">
          <div className="vs-stage-wrap">
            <div className={`vs-stage bg-${stageBg}`} style={{ aspectRatio: `${W} / ${H}` }}>
              <div className="vs-render" dangerouslySetInnerHTML={{ __html: svg }} />
              <svg
                ref={overlayRef}
                className={`vs-overlay tool-${tool}`}
                viewBox={`0 0 ${W} ${H}`}
                onPointerDown={onStageDown}
                onPointerMove={onStageMove}
                onPointerUp={onStageUp}
                onPointerCancel={onStageUp}
              >
                {guides.v && <line x1={W / 2} y1={0} x2={W / 2} y2={H} stroke="#ff4fd8" strokeWidth={2 * unit} />}
                {guides.h && <line x1={0} y1={H / 2} x2={W} y2={H / 2} stroke="#ff4fd8" strokeWidth={2 * unit} />}
                {selection}
                {preview}
              </svg>
            </div>
          </div>
          <div className="vs-stage-opts">
            <span>Fond d'aperçu :</span>
            {(["checker", "dark", "light"] as const).map((b) => (
              <button key={b} className={stageBg === b ? "on" : ""} onClick={() => setStageBg(b)}>{b === "checker" ? "Transparent" : b === "dark" ? "Noir" : "Blanc"}</button>
            ))}
            <span className="vs-hint">{tool === "select" ? "Clique un objet pour le choisir · glisse pour le bouger · Maj = ligne droite" : tool === "path" ? "Dessine à main levée" : tool === "text" ? "Clique où tu veux écrire" : "Glisse pour dessiner la forme (ou clique)"}</span>
          </div>
        </main>

        {/* Propriétés */}
        <aside className="vs-props">
          {!sel ? (
            <>
              <h4>Animation</h4>
              <label className="vs-field">Durée (secondes)
                <input type="number" min={0.5} max={30} step={0.5} value={doc.duration} onChange={(e) => commit({ ...doc, duration: Math.min(30, Math.max(0.5, Number(e.target.value) || 3)) })} />
              </label>
              <label className="vs-field">Fond
                <span className="vs-row">
                  <button className={doc.bg === "none" ? "on" : ""} onClick={() => commit({ ...doc, bg: "none" })}>Transparent</button>
                  <input type="color" value={doc.bg === "none" ? "#000000" : doc.bg} onChange={(e) => commit({ ...doc, bg: e.target.value })} aria-label="Couleur de fond" />
                </span>
              </label>
              <p className="vs-help">
                <b>Comment faire :</b><br />
                1. Choisis une forme à gauche et dessine-la.<br />
                2. Mets la tête de lecture à un moment, change une valeur et clique sur ◆ pour créer une image clé.<br />
                3. Va à un autre moment, change la valeur : l'animation se crée toute seule entre les deux.<br />
                Ou utilise les <b>animations en 1 clic</b> et les <b>modèles</b>.
              </p>
              <p className="vs-help small">Raccourcis : Espace lecture · Ctrl+Z annuler · Ctrl+D dupliquer · Suppr effacer · flèches pour déplacer (Maj = ×10)</p>
            </>
          ) : (
            <>
              <h4>
                <input className="vs-objname" value={sel.name} onChange={(e) => updateObj(sel.id, (o) => ({ ...o, name: e.target.value }))} aria-label="Nom de l'objet" />
              </h4>

              <section>
                <h5>Couleurs</h5>
                <div className="vs-prop">
                  <span>Couleur</span>
                  <input type="color" value={String(valueAt(sel, "fill", t))} onChange={(e) => updateObj(sel.id, (o) => changeValue(o, "fill", t, e.target.value))} />
                  <KeyBtn sel={sel} track="fill" t={t} onClick={() => toggleKey("fill")} />
                </div>
                <div className="vs-swatches">
                  {SWATCHES.map((c) => <button key={c} style={{ background: c }} aria-label={`Couleur ${c}`} onClick={() => updateObj(sel.id, (o) => changeValue(o, "fill", t, c))} />)}
                </div>
                {sel.kind !== "line" && sel.kind !== "path" && (
                  <div className="vs-prop">
                    <span>Dégradé</span>
                    <input type="checkbox" checked={Boolean(sel.gradient)} onChange={(e) => updateObj(sel.id, (o) => ({ ...o, gradient: e.target.checked ? "#ff9a3c" : "" }))} />
                    {sel.gradient && <input type="color" value={sel.gradient} onChange={(e) => updateObj(sel.id, (o) => ({ ...o, gradient: e.target.value }))} />}
                  </div>
                )}
                <div className="vs-prop">
                  <span>Contour</span>
                  <input type="checkbox" checked={sel.stroke !== "none"} onChange={(e) => updateObj(sel.id, (o) => ({ ...o, stroke: e.target.checked ? "#000000" : "none", strokeW: e.target.checked ? Math.max(o.strokeW, 6) : o.strokeW }))} />
                  {sel.stroke !== "none" && <input type="color" value={sel.stroke} onChange={(e) => updateObj(sel.id, (o) => ({ ...o, stroke: e.target.value }))} />}
                </div>
                {(sel.stroke !== "none" || sel.kind === "line" || sel.kind === "path") && (
                  <Slider label="Épaisseur" min={1} max={80} step={1} value={sel.strokeW} onChange={(v) => updateObj(sel.id, (o) => ({ ...o, strokeW: v }))} />
                )}
              </section>

              <section>
                <h5>Forme</h5>
                {sel.kind === "text" ? (
                  <>
                    <textarea value={sel.text} rows={2} onChange={(e) => updateObj(sel.id, (o) => ({ ...o, text: e.target.value }))} aria-label="Texte" />
                    <div className="vs-prop">
                      <span>Police</span>
                      <select value={sel.font} onChange={(e) => updateObj(sel.id, (o) => ({ ...o, font: e.target.value }))}>
                        {FONTS.map((f) => <option key={f} value={f} style={{ fontFamily: f }}>{f.split(",")[0]}</option>)}
                      </select>
                    </div>
                    <div className="vs-prop">
                      <span>Graisse</span>
                      <select value={sel.weight} onChange={(e) => updateObj(sel.id, (o) => ({ ...o, weight: Number(e.target.value) }))}>
                        <option value={400}>Normal</option>
                        <option value={700}>Gras</option>
                        <option value={900}>Très gras</option>
                      </select>
                    </div>
                    <Slider label="Taille" min={10} max={400} step={1} value={sel.h} onChange={(v) => updateObj(sel.id, (o) => ({ ...o, h: v }))} />
                  </>
                ) : (
                  <>
                    <Slider label="Largeur" min={4} max={Math.max(W, H)} step={1} value={sel.w} onChange={(v) => updateObj(sel.id, (o) => ({ ...o, w: v }))} />
                    {sel.kind !== "line" && <Slider label="Hauteur" min={4} max={Math.max(W, H)} step={1} value={sel.h} onChange={(v) => updateObj(sel.id, (o) => ({ ...o, h: v }))} />}
                  </>
                )}
                {sel.kind === "person" && (
                  <div className="vs-prop">
                    <span>Style</span>
                    <select value={sel.look ?? "stick"} onChange={(e) => updateObj(sel.id, (o) => ({ ...o, look: e.target.value as "stick" | "toon" }))}>
                      <option value="toon">Cartoon (corps coloré)</option>
                      <option value="stick">Bonhomme bâton</option>
                    </select>
                  </div>
                )}
                {sel.kind === "person" && (
                  <div className="vs-prop">
                    <span>Expression</span>
                    <select value={String(valueAt(sel, "mood", t))} onChange={(e) => updateObj(sel.id, (o) => changeValue(o, "mood", t, e.target.value))}>
                      {MOODS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                    </select>
                    <KeyBtn sel={sel} track="mood" t={t} onClick={() => toggleKey("mood")} />
                  </div>
                )}
                {sel.kind === "person" && sel.look === "toon" && (
                  <>
                    <div className="vs-prop">
                      <span>Cheveux</span>
                      <select value={sel.hair ?? "short"} onChange={(e) => updateObj(sel.id, (o) => ({ ...o, hair: e.target.value as VObj["hair"] }))}>
                        {HAIRS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                      </select>
                      <input type="color" value={sel.hairColor ?? "#4a2f1f"} onChange={(e) => updateObj(sel.id, (o) => ({ ...o, hairColor: e.target.value }))} aria-label="Couleur des cheveux" />
                    </div>
                    <div className="vs-prop">
                      <span>Peau</span>
                      <span className="vs-skins">
                        {SKINS.map((c) => <button key={c} className={(sel.skin ?? "#f5c9a0") === c ? "on" : ""} style={{ background: c }} aria-label={`Peau ${c}`} onClick={() => updateObj(sel.id, (o) => ({ ...o, skin: c }))} />)}
                      </span>
                    </div>
                  </>
                )}
                {sel.kind === "rect" && <Slider label="Coins arrondis" min={0} max={300} step={1} value={sel.radius} onChange={(v) => updateObj(sel.id, (o) => ({ ...o, radius: v }))} />}
                {(sel.kind === "star" || sel.kind === "polygon") && <Slider label={sel.kind === "star" ? "Branches" : "Côtés"} min={3} max={16} step={1} value={sel.points} onChange={(v) => updateObj(sel.id, (o) => ({ ...o, points: v }))} />}
              </section>

              <section>
                <h5>Transformation <small>◆ = image clé à {t.toFixed(2)} s</small></h5>
                {TRACKS.filter((tr) => tr.id !== "fill" && tr.id !== "mood" && (!tr.person || sel.kind === "person")).map((tr) => (
                  <div className="vs-prop" key={tr.id}>
                    <span>{tr.label}</span>
                    <input
                      type="number"
                      step={tr.step}
                      min={tr.min}
                      max={tr.max}
                      value={round(Number(valueAt(sel, tr.id, t)), tr.step < 1 ? 2 : 1)}
                      onChange={(e) => {
                        let v = Number(e.target.value);
                        if (Number.isNaN(v)) return;
                        if (tr.min !== undefined) v = Math.max(tr.min, v);
                        if (tr.max !== undefined) v = Math.min(tr.max, v);
                        updateObj(sel.id, (o) => changeValue(o, tr.id, t, v));
                      }}
                    />
                    <KeyBtn sel={sel} track={tr.id} t={t} onClick={() => toggleKey(tr.id)} />
                  </div>
                ))}
              </section>

              <section>
                <h5>Effets</h5>
                <Slider label="Lueur" min={0} max={40} step={1} value={sel.glow} onChange={(v) => updateObj(sel.id, (o) => ({ ...o, glow: v }))} />
                <label className="vs-check"><input type="checkbox" checked={sel.shadow} onChange={(e) => updateObj(sel.id, (o) => ({ ...o, shadow: e.target.checked }))} /> Ombre portée</label>
              </section>

              <section>
                <h5>Animations en 1 clic <small>à partir de {t.toFixed(2)} s</small></h5>
                <div className="vs-presets">
                  {PRESETS.filter((p) => (!p.textOnly || sel.kind === "text") && (!p.personOnly || sel.kind === "person")).map((p) => (
                    <button key={p.id} onClick={() => updateObj(sel.id, (o) => applyPreset(o, p.id, t, W, H, doc.duration))}>{p.label}</button>
                  ))}
                </div>
                <button className="vs-link" onClick={() => updateObj(sel.id, (o) => ({ ...o, base: stateAt(o, t), tracks: {} }))}>✕ Retirer toute l'animation de cet objet</button>
              </section>

              <section>
                <h5>Organisation</h5>
                <div className="vs-row wrap">
                  <button onClick={duplicate}>⧉ Dupliquer</button>
                  <button onClick={() => reorder("top")}>⤒ Devant</button>
                  <button onClick={() => reorder(1)}>↑</button>
                  <button onClick={() => reorder(-1)}>↓</button>
                  <button onClick={() => reorder("bottom")}>⤓ Derrière</button>
                  <button className="vs-danger" onClick={removeSelected}>🗑 Supprimer</button>
                </div>
              </section>
            </>
          )}
        </aside>
      </div>

      {/* Timeline */}
      <footer className="vs-timeline">
        <div className="vs-transport">
          <button onClick={() => { setT(0); setPlaying(false); }} title="Début">⏮</button>
          <button className="vs-play" onClick={() => { if (t >= doc.duration - 0.01) setT(0); setPlaying((p) => !p); }} title="Lecture (Espace)">{playing ? "⏸" : "▶"}</button>
          <span className="vs-time">{t.toFixed(2)} s <small>/ {doc.duration.toFixed(2)} s</small></span>
          <label className="vs-check"><input type="checkbox" checked={loopPreview} onChange={(e) => setLoopPreview(e.target.checked)} /> Boucle</label>
          {activeKey && selKey && (
            <div className="vs-keyedit">
              <b>◆ {TRACKS.find((tr) => tr.id === selKey.track)?.label}</b>
              <label>à <input type="number" step={0.05} min={0} max={doc.duration} value={activeKey.t} onChange={(e) => editKey({ t: Math.min(doc.duration, Math.max(0, Number(e.target.value) || 0)) })} /> s</label>
              <label>courbe
                <select value={activeKey.ease} onChange={(e) => editKey({ ease: e.target.value as Ease })}>
                  {EASES.map((ez) => <option key={ez.id} value={ez.id}>{ez.label}</option>)}
                </select>
              </label>
              <button className="vs-danger" onClick={removeKey}>Supprimer</button>
            </div>
          )}
        </div>

        <div className="vs-tl-grid" onPointerMove={onKeyMove} onPointerUp={() => drag?.mode === "key" && setDrag(null)}>
          <div className="vs-tl-head" />
          <div className="vs-ruler" ref={laneRef} onPointerDown={(e) => { scrub(e); (e.currentTarget as Element).setPointerCapture(e.pointerId); }} onPointerMove={(e) => e.buttons === 1 && !drag && scrub(e)}>
            {ticks.map((s) => <span key={s} style={{ left: pct(s) }}>{s}s</span>)}
            <i className="vs-playhead" style={{ left: pct(t) }} />
          </div>

          {ordered.length === 0 && <p className="vs-empty">Aucun objet. Choisis un outil à gauche ou un modèle en haut.</p>}

          {ordered.map((o) => {
            const tracks = (Object.keys(o.tracks) as Track[]).filter((tr) => o.tracks[tr]?.length);
            const all = [...new Set(tracks.flatMap((tr) => o.tracks[tr]!.map((k) => k.t)))];
            const open = o.id === selId;
            return (
              <div key={o.id} className={`vs-tl-obj${open ? " open" : ""}`}>
                <div className="vs-tl-head">
                  <button onClick={() => updateObj(o.id, (x) => ({ ...x, hidden: !x.hidden }))} title={o.hidden ? "Afficher" : "Cacher"}>{o.hidden ? "🙈" : "👁"}</button>
                  <button onClick={() => updateObj(o.id, (x) => ({ ...x, locked: !x.locked }))} title={o.locked ? "Déverrouiller" : "Verrouiller"}>{o.locked ? "🔒" : "🔓"}</button>
                  <span className="vs-tl-name" onClick={() => { setSelId(o.id); setSelKey(null); }}>{o.name}</span>
                </div>
                <div className="vs-lane" onPointerDown={(e) => { setSelId(o.id); scrub(e); }}>
                  {!open && all.map((kt) => <i key={kt} className="vs-key ghost" style={{ left: pct(kt) }} />)}
                  <i className="vs-playhead" style={{ left: pct(t) }} />
                </div>
                {open && tracks.map((tr) => (
                  <div key={tr} className="vs-tl-track">
                    <div className="vs-tl-head sub">{TRACKS.find((x) => x.id === tr)?.label}</div>
                    <div className="vs-lane" onPointerDown={scrub}>
                      {o.tracks[tr]!.map((k) => (
                        <i
                          key={k.t}
                          className={`vs-key${selKey && selKey.id === o.id && selKey.track === tr && Math.abs(selKey.t - k.t) < 0.005 ? " on" : ""}`}
                          style={{ left: pct(k.t) }}
                          title={`${k.t.toFixed(2)} s · ${EASES.find((ez) => ez.id === k.ease)?.label}`}
                          onPointerDown={(e) => onKeyDown(e, o.id, tr, k.t)}
                        />
                      ))}
                      <i className="vs-playhead" style={{ left: pct(t) }} />
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </footer>
    </div>
  );
}

function KeyBtn({ sel, track, t, onClick }: { sel: VObj; track: Track; t: number; onClick: () => void }) {
  const keys = sel.tracks[track] ?? [];
  const here = keys.some((k) => Math.abs(k.t - t) < 0.005);
  return (
    <button className={`vs-keybtn${here ? " here" : keys.length ? " anim" : ""}`} onClick={onClick} title={here ? "Retirer l'image clé" : "Ajouter une image clé ici"}>
      ◆
    </button>
  );
}

function Slider({ label, min, max, step, value, onChange }: { label: string; min: number; max: number; step: number; value: number; onChange: (v: number) => void }) {
  return (
    <div className="vs-prop">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <input type="number" min={min} max={max} step={step} value={round(value, 1)} onChange={(e) => { const v = Number(e.target.value); if (!Number.isNaN(v)) onChange(v); }} />
    </div>
  );
}

export default VectorStudio;