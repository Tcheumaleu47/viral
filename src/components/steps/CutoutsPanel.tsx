import { useEffect, useRef, useState } from "react";
import type { Format } from "../../types";
import { deleteFile, getFile, putFile } from "./flowStore";
import "./cutouts.css";

// Image indépendante : un personnage ou un objet qui entre à l'écran depuis un côté
export interface Cutout {
  id: string;
  name: string;
  cut: boolean; // fond enlevé ?
  entrance: "bottom" | "top" | "left" | "right" | "fade" | "pop";
  x: "left" | "center" | "right";
  y: "bottom" | "center" | "top";
  height: number; // % de la hauteur de la vidéo
  start: number; // secondes
  duration: number; // 0 = jusqu'à la fin
  speed: number; // durée de l'entrée en secondes
  tint?: "none" | "red" | "gold" | "blue" | "bw"; // couleur de l'image
}

const MAX_CUTOUTS = 5;
const ENTRANCES: { id: Cutout["entrance"]; label: string }[] = [
  { id: "bottom", label: "⬆️ Du bas" },
  { id: "top", label: "⬇️ Du haut" },
  { id: "left", label: "➡️ De la gauche" },
  { id: "right", label: "⬅️ De la droite" },
  { id: "fade", label: "🌫️ Fondu" },
  { id: "pop", label: "💥 Pop" },
];
const XS: { id: Cutout["x"]; label: string }[] = [
  { id: "left", label: "Gauche" },
  { id: "center", label: "Centre" },
  { id: "right", label: "Droite" },
];
const YS: { id: Cutout["y"]; label: string }[] = [
  { id: "bottom", label: "En bas" },
  { id: "center", label: "Au milieu" },
  { id: "top", label: "En haut" },
];

const TINTS: { id: NonNullable<Cutout["tint"]>; label: string }[] = [
  { id: "none", label: "Naturelle" },
  { id: "red", label: "🔴 Rouge" },
  { id: "gold", label: "🟡 Or" },
  { id: "blue", label: "🔵 Bleu" },
  { id: "bw", label: "⚫ Noir et blanc" },
];
// Même rendu dans l'aperçu (approximatif) que dans la vidéo
const TINT_CSS: Record<string, string> = {
  none: "none",
  red: "grayscale(1) sepia(1) saturate(6) hue-rotate(-35deg)",
  gold: "grayscale(1) sepia(1) saturate(2.5) brightness(1.05)",
  blue: "grayscale(1) sepia(1) saturate(4) hue-rotate(180deg)",
  bw: "grayscale(1)",
};

const fileKey = (id: string) => `cutout-${id}`;
const originalKey = (id: string) => `cutout-${id}-original`;

// Détourage par le serveur (rembg), comme « Supprimer l'arrière-plan » dans CapCut
export async function removeBackground(file: Blob): Promise<File> {
  const response = await fetch("/api/remove-bg", { method: "POST", headers: { "Content-Type": file.type || "image/png" }, body: file });
  if (!response.ok) {
    const data: { error?: string } = await response.json().catch(() => ({}));
    throw new Error(data.error || "Le détourage a échoué.");
  }
  return new File([await response.blob()], "detoure.png", { type: "image/png" });
}

// Bouton « Enlever le fond » pour le logo
export function LogoCutButton({ logo, onChange }: { logo: File; onChange: (file: File) => void }) {
  const [original, setOriginal] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cutDone = original !== null && logo.name.startsWith("detoure");

  async function cut() {
    setBusy(true);
    setError("");
    try {
      const result = await removeBackground(logo);
      setOriginal(logo);
      onChange(new File([result], `detoure-${logo.name.replace(/\.\w+$/, "")}.png`, { type: "image/png" }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Le détourage a échoué.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {!cutDone ? (
        <button type="button" className="co-cut" onClick={() => void cut()} disabled={busy}>
          {busy ? "✂️ Détourage…" : "✂️ Enlever le fond"}
        </button>
      ) : (
        <button type="button" className="co-chip" onClick={() => original && onChange(original)}>
          ↩️ Remettre le fond
        </button>
      )}
      {error && <span className="co-error">{error}</span>}
    </>
  );
}

interface CutoutsPanelProps {
  format: Format;
  cutouts: Cutout[];
  setCutouts: (cutouts: Cutout[]) => void;
}

function CutoutsPanel({ format, cutouts, setCutouts }: CutoutsPanelProps) {
  const input = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState<string | null>(cutouts[0]?.id ?? null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [replay, setReplay] = useState(0);

  const current = cutouts.find((c) => c.id === selected) ?? null;
  const signature = cutouts.map((c) => `${c.id}:${c.cut}`).join("|");

  // Aperçus des images (lues dans le stockage du navigateur)
  useEffect(() => {
    let alive = true;
    const made: string[] = [];
    Promise.all(
      cutouts.map(async (c) => {
        const file = await getFile(fileKey(c.id)).catch(() => undefined);
        if (!file) return [c.id, ""] as const;
        const url = URL.createObjectURL(file);
        made.push(url);
        return [c.id, url] as const;
      }),
    ).then((pairs) => alive && setUrls(Object.fromEntries(pairs)));
    return () => {
      alive = false;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  function update(change: Partial<Cutout>) {
    if (!current) return;
    setCutouts(cutouts.map((c) => (c.id === current.id ? { ...c, ...change } : c)));
    setReplay((n) => n + 1);
  }

  async function add(file: File | undefined) {
    setError("");
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 15 * 1024 * 1024) return setError("Image refusée : PNG, JPG ou WEBP de 15 Mo maximum.");
    if (cutouts.length >= MAX_CUTOUTS) return setError(`Maximum ${MAX_CUTOUTS} images indépendantes.`);
    const id = `${Date.now()}`;
    await putFile(fileKey(id), file);
    const fresh: Cutout = { id, name: file.name, cut: false, entrance: "bottom", x: "left", y: "bottom", height: 60, start: 0, duration: 0, speed: 0.8 };
    setCutouts([...cutouts, fresh]);
    setSelected(id);
    setReplay((n) => n + 1);
  }

  async function toggleCut() {
    if (!current) return;
    setError("");
    try {
      if (current.cut) {
        const original = await getFile(originalKey(current.id));
        if (original) await putFile(fileKey(current.id), original);
        update({ cut: false });
        return;
      }
      setBusy("✂️ Détourage en cours… (la toute première fois, 1 à 2 minutes)");
      const file = await getFile(fileKey(current.id));
      if (!file) throw new Error("Image introuvable, importe-la à nouveau.");
      const result = await removeBackground(file);
      await putFile(originalKey(current.id), file);
      await putFile(fileKey(current.id), result);
      update({ cut: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Le détourage a échoué.");
    } finally {
      setBusy("");
    }
  }

  function remove() {
    if (!current) return;
    deleteFile(fileKey(current.id)).catch(() => {});
    deleteFile(originalKey(current.id)).catch(() => {});
    const rest = cutouts.filter((c) => c.id !== current.id);
    setCutouts(rest);
    setSelected(rest[0]?.id ?? null);
  }

  const vertical = format === "9:16";

  return (
    <div className="co">
      <div className="co-list">
        {cutouts.map((c) => (
          <button key={c.id} type="button" className={`co-thumb${c.id === selected ? " on" : ""}`} onClick={() => { setSelected(c.id); setReplay((n) => n + 1); }}>
            {urls[c.id] ? <img src={urls[c.id]} alt="" /> : <span>🖼️</span>}
            {c.cut && <i className="co-badge">✂️</i>}
          </button>
        ))}
        {cutouts.length < MAX_CUTOUTS && (
          <button type="button" className="co-add" onClick={() => input.current?.click()}>
            ＋<small>Ajouter</small>
          </button>
        )}
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          onChange={(e) => {
            void add(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>

      {error && <p className="co-error">{error}</p>}

      {current && (
        <div className="co-body">
          <div className="co-settings">
            <div className="co-row">
              <button type="button" className={current.cut ? "co-chip" : "co-cut"} onClick={() => void toggleCut()} disabled={Boolean(busy)}>
                {current.cut ? "↩️ Remettre le fond" : "✂️ Enlever le fond"}
              </button>
              <button type="button" className="co-chip co-del" onClick={remove}>
                🗑 Retirer
              </button>
            </div>
            {busy && <p className="co-busy">{busy}</p>}

            <p className="co-label">Elle apparaît…</p>
            <div className="co-chips">
              {ENTRANCES.map((o) => (
                <button key={o.id} type="button" className={current.entrance === o.id ? "on" : ""} onClick={() => update({ entrance: o.id })}>
                  {o.label}
                </button>
              ))}
            </div>

            <p className="co-label">…et se place</p>
            <div className="co-chips">
              {XS.map((o) => (
                <button key={o.id} type="button" className={current.x === o.id ? "on" : ""} onClick={() => update({ x: o.id })}>
                  {o.label}
                </button>
              ))}
            </div>
            <div className="co-chips">
              {YS.map((o) => (
                <button key={o.id} type="button" className={current.y === o.id ? "on" : ""} onClick={() => update({ y: o.id })}>
                  {o.label}
                </button>
              ))}
            </div>

            <p className="co-label">Couleur de l'image</p>
            <div className="co-chips">
              {TINTS.map((o) => (
                <button key={o.id} type="button" className={(current.tint ?? "none") === o.id ? "on" : ""} onClick={() => update({ tint: o.id })}>
                  {o.label}
                </button>
              ))}
            </div>

            <label className="co-label">
              Taille · {current.height} % de la hauteur
              <input type="range" min={15} max={100} step={5} value={current.height} onChange={(e) => update({ height: Number(e.target.value) })} />
            </label>
            <label className="co-label">
              Apparaît à · {current.start.toFixed(1)} s
              <input type="range" min={0} max={60} step={0.5} value={current.start} onChange={(e) => update({ start: Number(e.target.value) })} />
            </label>
            <label className="co-label">
              Reste à l'écran · {current.duration === 0 ? "jusqu'à la fin" : `${current.duration.toFixed(1)} s`}
              <input type="range" min={0} max={30} step={0.5} value={current.duration} onChange={(e) => update({ duration: Number(e.target.value) })} />
            </label>
            <label className="co-label">
              Vitesse d'entrée · {current.speed.toFixed(1)} s
              <input type="range" min={0.2} max={3} step={0.1} value={current.speed} onChange={(e) => update({ speed: Number(e.target.value) })} />
            </label>
          </div>

          <div className={`co-stage ${vertical ? "vertical" : "wide"}`}>
            {urls[current.id] && (
              <img
                key={`${replay}-${current.entrance}`}
                src={urls[current.id]}
                alt=""
                className={`co-img in-${current.entrance} x-${current.x} y-${current.y}`}
                style={{ height: `${current.height}%`, filter: TINT_CSS[current.tint ?? "none"], ["--co-speed" as string]: `${current.speed}s` }}
              />
            )}
            <button type="button" className="co-replay" onClick={() => setReplay((n) => n + 1)}>
              ▶ Revoir
            </button>
          </div>
        </div>
      )}

      {cutouts.length === 0 && (
        <p className="co-empty">Ajoute un personnage, un objet ou un produit : il entre à l'écran du côté que tu choisis, avec ou sans son fond.</p>
      )}
    </div>
  );
}

export default CutoutsPanel;