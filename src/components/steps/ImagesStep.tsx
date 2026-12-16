import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, CSSProperties, DragEvent, ReactNode } from "react";
import type { Format, MediaItem } from "../../types";
import CutoutsPanel, { LogoCutButton, type Cutout } from "./CutoutsPanel";

// Étape « Images » de Texte → Vidéo
export type FilterId = "natural" | "vivid" | "cinema" | "mono" | "sepia" | "dark";
export type LogoPlace = "top-left" | "top-right" | "bottom-left" | "bottom-right";

// Réglages propres à une image (éditeur image par image)
export interface ImageEdit {
  fit: "blur" | "black" | "cover";
  brightness: number;
  contrast: number;
  saturation: number;
  gray: number;
  zoom: number;
  x: number;
  y: number;
}

export const EDIT_DEFAULT: ImageEdit = { fit: "cover", brightness: 100, contrast: 100, saturation: 100, gray: 0, zoom: 100, x: 50, y: 50 };

export interface ImageSettings {
  count: number; // nombre d'images dans la vidéo
  fit: "cover" | "contain";
  filter: FilterId;
  timing: "auto" | "manual";
  seconds: number; // durée de chaque image en mode manuel
  logo: File | null;
  logoPlace: LogoPlace;
  edits: Record<string, ImageEdit>; // réglages de chaque image, par identifiant
  cutouts: Cutout[]; // images indépendantes (personnages, objets…)
}

export const IMAGE_DEFAULTS: ImageSettings = { count: 3, fit: "cover", filter: "natural", timing: "auto", seconds: 3, logo: null, logoPlace: "top-right", edits: {}, cutouts: [] };

// Filtres : réglages envoyés au serveur (look) et aperçu dans la page (CSS)
export const FILTERS: { id: FilterId; label: string; look: { brightness: number; contrast: number; saturation: number; sepia: boolean; vignette: boolean }; css: string; vignette?: boolean }[] = [
  { id: "natural", label: "Naturel", look: { brightness: 0, contrast: 1, saturation: 1, sepia: false, vignette: false }, css: "none" },
  { id: "vivid", label: "Vif", look: { brightness: 0.02, contrast: 1.15, saturation: 1.35, sepia: false, vignette: false }, css: "brightness(1.02) contrast(1.15) saturate(1.35)" },
  { id: "cinema", label: "Cinéma", look: { brightness: -0.06, contrast: 1.25, saturation: 0.75, sepia: false, vignette: true }, css: "brightness(0.94) contrast(1.25) saturate(0.75)", vignette: true },
  { id: "mono", label: "Noir et blanc", look: { brightness: 0, contrast: 1.2, saturation: 0, sepia: false, vignette: false }, css: "contrast(1.2) grayscale(1)" },
  { id: "sepia", label: "Sépia", look: { brightness: 0, contrast: 1.05, saturation: 1, sepia: true, vignette: false }, css: "contrast(1.05) sepia(1)" },
  { id: "dark", label: "Mystère", look: { brightness: -0.12, contrast: 1.3, saturation: 0.55, sepia: false, vignette: true }, css: "brightness(0.88) contrast(1.3) saturate(0.55)", vignette: true },
];

const LOGO_PLACES: { id: LogoPlace; label: string }[] = [
  { id: "top-left", label: "↖ Haut gauche" },
  { id: "top-right", label: "↗ Haut droite" },
  { id: "bottom-left", label: "↙ Bas gauche" },
  { id: "bottom-right", label: "↘ Bas droite" },
];

const MAX_SIZE = 15 * 1024 * 1024;
const isImage = (f: File) => /^image\/(png|jpeg|webp)$/.test(f.type);

// Nombre d'images conseillé : environ une image toutes les deux phrases
export function recommendedCount(script: string) {
  const sentences = script.split(/(?<=[.!?…])\s+|\n+/).filter((s) => /[\p{L}\p{N}]/u.test(s)).length;
  return Math.max(1, Math.min(20, Math.ceil(sentences / 2) || 3));
}

/* ---------- Ma bibliothèque : images gardées dans le navigateur (IndexedDB) ---------- */

interface LibraryItem { id: string; name: string; type: string; blob: Blob; added: number }

function openLibrary(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("viral-bibliotheque", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("images", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function libraryRun<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await openLibrary();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("images", mode);
    const request = work(tx.objectStore("images"));
    tx.oncomplete = () => {
      db.close();
      resolve(request ? request.result : undefined);
    };
    tx.onerror = () => reject(tx.error);
  });
}

const libraryList = async () => ((await libraryRun<LibraryItem[]>("readonly", (s) => s.getAll())) ?? []).sort((a, b) => b.added - a.added);
const libraryDelete = (id: string) => libraryRun("readwrite", (s) => { s.delete(id); });
async function librarySave(files: File[]) {
  const known = await libraryList();
  const fresh = files.filter((f) => !known.some((k) => k.name === f.name && k.blob.size === f.size));
  await libraryRun("readwrite", (s) => {
    fresh.forEach((f) => s.put({ id: crypto.randomUUID(), name: f.name, type: f.type, blob: f, added: Date.now() }));
  });
  // 60 images maximum : les plus anciennes partent
  const all = await libraryList();
  for (const old of all.slice(60)) await libraryDelete(old.id);
}

/* ---------- L'étape ---------- */

interface ImagesStepProps {
  script: string;
  format: Format;
  media: MediaItem[];
  onAdd: (files: FileList) => void;
  onRemove: (id: string) => void;
  onReorder: (media: MediaItem[]) => void;
  imgs: ImageSettings;
  setImgs: (imgs: ImageSettings) => void;
}

function ImagesStep({ script, format, media, onAdd, onRemove, onReorder, imgs, setImgs }: ImagesStepProps) {
  const input = useRef<HTMLInputElement>(null);
  const logoInput = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState("");
  const [dragging, setDragging] = useState(false);
  const [zoom, setZoom] = useState<number | null>(null);
  const [editing, setEditing] = useState(0);
  const [library, setLibrary] = useState<(LibraryItem & { url: string })[] | null>(null);
  const [keep, setKeep] = useState(true);
  const [logoUrl, setLogoUrl] = useState("");
  const set = <K extends keyof ImageSettings>(key: K, value: ImageSettings[K]) => setImgs({ ...imgs, [key]: value });

  const images = media.filter((m) => m.kind === "image");
  const others = media.filter((m) => m.kind !== "image");
  const recommended = script.trim() ? recommendedCount(script) : null;
  const filter = FILTERS.find((f) => f.id === imgs.filter) ?? FILTERS[0];
  const current = images[Math.min(editing, images.length - 1)];
  const edit = (current && imgs.edits[current.id]) || EDIT_DEFAULT;
  const setEdit = (key: keyof ImageEdit, value: ImageEdit[keyof ImageEdit]) =>
    current && setImgs({ ...imgs, edits: { ...imgs.edits, [current.id]: { ...edit, [key]: value } } });
  const applyToAll = () => setImgs({ ...imgs, edits: Object.fromEntries(images.map((m) => [m.id, { ...edit }])) });
  const resetEdit = () => current && setImgs({ ...imgs, edits: { ...imgs.edits, [current.id]: { ...EDIT_DEFAULT } } });

  // Ajout d'images (import, glisser-déposer, coller, bibliothèque)
  function add(files: File[], fromLibrary = false) {
    const ok = files.filter((f) => isImage(f) && f.size <= MAX_SIZE);
    const room = 20 - images.length;
    const kept = ok.slice(0, Math.max(0, room));
    const refused = files.length - ok.length;
    setNotice(
      refused ? `${refused} fichier(s) refusé(s) : PNG, JPG ou WEBP de 15 Mo maximum.`
      : ok.length > room ? "20 images maximum : les images en trop n'ont pas été ajoutées."
      : ""
    );
    if (!kept.length) return;
    const list = new DataTransfer();
    kept.forEach((f) => list.items.add(f));
    onAdd(list.files);
    if (keep && !fromLibrary) librarySave(kept).catch(() => {});
    // Premier ajout : le nombre d'images suit ce qui a été importé
    if (images.length === 0) set("count", Math.min(20, Math.max(kept.length, recommended ?? kept.length)));
  }

  function pick(event: ChangeEvent<HTMLInputElement>) {
    add(Array.from(event.target.files ?? []));
    event.target.value = "";
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    add(Array.from(event.dataTransfer.files));
  }

  // Coller une image copiée (Ctrl+V)
  useEffect(() => {
    function paste(event: ClipboardEvent) {
      const files = Array.from(event.clipboardData?.files ?? []).filter(isImage);
      if (files.length) {
        event.preventDefault();
        add(files.map((f, i) => new File([f], f.name === "image.png" ? `collée-${Date.now()}-${i}.png` : f.name, { type: f.type })));
      }
    }
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  });

  // Aperçu en grand : flèches du clavier et Échap
  useEffect(() => {
    if (zoom === null) return;
    function key(event: KeyboardEvent) {
      if (event.key === "Escape") setZoom(null);
      if (event.key === "ArrowRight") setZoom((z) => (z === null ? z : (z + 1) % images.length));
      if (event.key === "ArrowLeft") setZoom((z) => (z === null ? z : (z - 1 + images.length) % images.length));
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [zoom, images.length]);

  // Adresse d'aperçu du logo
  useEffect(() => {
    if (!imgs.logo) return setLogoUrl("");
    const url = URL.createObjectURL(imgs.logo);
    setLogoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [imgs.logo]);

  // Réordonner, mélanger (les autres médias restent à la fin)
  function move(index: number, step: number) {
    const next = [...images];
    const target = index + step;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    onReorder([...next, ...others]);
  }

  function shuffle() {
    const next = [...images];
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    onReorder([...next, ...others]);
  }

  async function openLibraryPanel() {
    try {
      const items = await libraryList();
      setLibrary(items.map((item) => ({ ...item, url: URL.createObjectURL(item.blob) })));
    } catch {
      setNotice("Ta bibliothèque n'est pas disponible dans ce navigateur.");
    }
  }

  function closeLibrary() {
    library?.forEach((item) => URL.revokeObjectURL(item.url));
    setLibrary(null);
  }

  async function removeFromLibrary(id: string) {
    await libraryDelete(id);
    setLibrary((items) => {
      const gone = items?.find((i) => i.id === id);
      if (gone) URL.revokeObjectURL(gone.url);
      return items?.filter((i) => i.id !== id) ?? null;
    });
  }

  const vertical = format === "9:16";
  const missing = images.length > 0 && images.length < imgs.count;

  return (
    <section className="wizard-card">
      <header className="wizard-card-head">
        <span className="wizard-num">07</span>
        <div>
          <h2>Images</h2>
          <p>Choisis d'abord la source des images, puis ajoute et règle tes propres images.</p>
        </div>
      </header>

      {/* 01 · Source */}
      <Panel num="01" title="D'où viennent tes images ?" hint="Choisis une source pour les images de ta vidéo.">
        <div style={grid3}>
          <SourceCard icon="✦" title="Images générées par IA" text="Viral crée toutes les images à partir du texte." soon />
          <SourceCard icon="↑" title="Images importées" text="Importe jusqu'à 20 images personnelles ou utilise ta bibliothèque." selected />
          <SourceCard icon="◐" title="Mix IA + import" text="Combine les images IA et les tiennes." soon />
        </div>
      </Panel>

      {/* Nombre d'images */}
      <div style={{ ...panel, display: "grid", gridTemplateColumns: "minmax(180px, 220px) 40px 1fr", alignItems: "center", gap: 16 }}>
        <div>
          <strong>Nombre d'images</strong>
          {recommended && (
            <button style={linkButton} onClick={() => set("count", recommended)}>
              ★ Recommandation Viral : {recommended}
            </button>
          )}
        </div>
        <b style={{ fontSize: 26, color: "#c9b8ff" }}>{imgs.count}</b>
        <input type="range" aria-label="Nombre d'images" min={1} max={20} value={imgs.count} onChange={(e) => set("count", Number(e.target.value))} style={{ width: "100%" }} />
      </div>

      {/* 02 · Images importées */}
      <Panel
        num="02"
        title="Tes images importées"
        hint="Glisse tes images ici, ou colle une image copiée avec Ctrl+V."
        side={
          <span style={counter}>
            {images.length}/{imgs.count}
          </span>
        }
      >
        <div
          style={{ ...dropZone, ...(dragging ? dropOn : {}) }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={drop}
        >
          <div>
            <strong>Ajouter tes images</strong>
            <small style={small}>PNG, JPG ou WEBP · 15 Mo maximum · 20 images maximum</small>
            <label style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 8, color: "#a5a8c0", fontSize: 13 }}>
              <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
              Garder aussi dans ma bibliothèque
            </label>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <button style={bigButton} onClick={openLibraryPanel}>🗂️ Ma bibliothèque</button>
            <button style={bigButton} onClick={() => input.current?.click()}>Importer des images</button>
          </div>
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={pick} />
        </div>

        {notice && <p style={{ ...small, color: "#ffd29a", marginTop: 10 }}>{notice}</p>}

        {images.length > 0 && (
          <>
            <div style={toolbar}>
              <span style={small}>Clique sur une image pour la régler, 🔍 pour l'agrandir. Les flèches changent l'ordre.</span>
              <div style={{ display: "flex", gap: 8 }}>
                <button style={chip} onClick={shuffle} disabled={images.length < 2}>🔀 Mélanger</button>
                <button style={chip} onClick={() => images.forEach((m) => onRemove(m.id))}>🗑️ Tout retirer</button>
              </div>
            </div>
            <div style={thumbs}>
              {images.map((m, i) => (
                <figure key={m.id} style={{ ...thumb, ...(current?.id === m.id ? thumbOn : {}) }}>
                  <button style={{ ...thumbImage, cursor: "pointer" }} onClick={() => setEditing(i)} aria-label={`Régler l'image ${i + 1}`}>
                    <img src={m.url} alt={m.name} style={{ width: "100%", height: "100%", objectFit: "cover", filter: `${filter.css === "none" ? "" : filter.css} ${editCss(imgs.edits[m.id] || EDIT_DEFAULT)}` }} />
                  </button>
                  <span style={{ ...badge, left: 6 }}>{i + 1}</span>
                  <button style={{ ...badge, left: "50%", transform: "translateX(-50%)", cursor: "zoom-in" }} aria-label={`Agrandir l'image ${i + 1}`} onClick={() => setZoom(i)}>🔍</button>
                  <button style={{ ...badge, right: 6, cursor: "pointer" }} aria-label={`Retirer l'image ${i + 1}`} onClick={() => onRemove(m.id)}>✕</button>
                  <div style={arrows}>
                    <button style={arrow} disabled={i === 0} aria-label="Avancer" onClick={() => move(i, -1)}>◀</button>
                    <button style={arrow} disabled={i === images.length - 1} aria-label="Reculer" onClick={() => move(i, 1)}>▶</button>
                  </div>
                </figure>
              ))}
            </div>
            {current && (
              <div style={editor}>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <div style={{ ...editPreview, width: vertical ? 260 : "100%", aspectRatio: vertical ? "9 / 16" : "16 / 9" }}>
                    <EditedImage url={current.url} edit={edit} filterCss={filter.css} />
                    {filter.vignette && <span style={vignette} />}
                    <span style={{ ...badge, top: "auto", bottom: 10, left: 10, padding: "4px 10px", height: "auto" }}>
                      Image {Math.min(editing, images.length - 1) + 1}
                    </span>
                  </div>
                </div>
                <div style={editPanel}>
                  <strong>Réglages de l'image {Math.min(editing, images.length - 1) + 1}</strong>
                  <small style={small}>{JSON.stringify(edit) === JSON.stringify(EDIT_DEFAULT) ? "Réglages neutres" : "Réglages personnalisés"}</small>
                  <p style={{ margin: "14px 0 8px", fontWeight: 600, fontSize: 14 }}>Cadrage vidéo</p>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
                    {([["blur", "Image entière (fond flouté)"], ["black", "Image entière (fond noir)"], ["cover", "Remplir (recadrer)"]] as const).map(([id, label]) => (
                      <button key={id} style={{ ...fitButton, ...(edit.fit === id ? cardOn : {}) }} aria-pressed={edit.fit === id} onClick={() => setEdit("fit", id)}>
                        {label}
                      </button>
                    ))}
                  </div>
                  <EditSlider label="Luminosité" value={edit.brightness} min={0} max={200} onChange={(v) => setEdit("brightness", v)} />
                  <EditSlider label="Contraste" value={edit.contrast} min={0} max={200} onChange={(v) => setEdit("contrast", v)} />
                  <EditSlider label="Saturation" value={edit.saturation} min={0} max={200} onChange={(v) => setEdit("saturation", v)} />
                  <EditSlider label="Noir et blanc" value={edit.gray} min={0} max={100} onChange={(v) => setEdit("gray", v)} />
                  <EditSlider label="Zoom" value={edit.zoom} min={100} max={300} onChange={(v) => setEdit("zoom", v)} />
                  <EditSlider label="Cadrage horizontal" value={edit.x} min={0} max={100} onChange={(v) => setEdit("x", v)} />
                  <EditSlider label="Cadrage vertical" value={edit.y} min={0} max={100} onChange={(v) => setEdit("y", v)} />
                  <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
                    <button style={{ ...bigButton, flex: 1, minWidth: 0 }} onClick={applyToAll}>Appliquer ces réglages à toutes</button>
                    <button style={chip} onClick={resetEdit}>Réinitialiser</button>
                  </div>
                </div>
              </div>
            )}
            {missing && (
              <p style={{ ...small, marginTop: 10 }}>
                Il manque {imgs.count - images.length} image(s) : tes images seront réutilisées dans l'ordre pour compléter.
              </p>
            )}
            {images.length > imgs.count && (
              <p style={{ ...small, marginTop: 10 }}>Seules les {imgs.count} premières images seront utilisées dans la vidéo.</p>
            )}
          </>
        )}
        {others.length > 0 && <p style={{ ...small, marginTop: 10 }}>{others.length} vidéo(s) importée(s) ne sont pas utilisées dans le MP4 pour l'instant.</p>}
      </Panel>

      {/* 03 · Rendu */}
      <Panel num="03" title="Rendu des images" hint="Couleurs et durée appliquées à toute la vidéo (le cadrage se règle image par image).">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 18 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <Field label="Filtre de couleur">
              <Chips options={FILTERS.map((f) => [f.id, f.label])} value={imgs.filter} onPick={(v) => set("filter", v as FilterId)} />
            </Field>
            <Field label="Durée de chaque image">
              <Chips options={[["auto", "Automatique (suit la voix)"], ["manual", "Manuelle"]]} value={imgs.timing} onPick={(v) => set("timing", v as ImageSettings["timing"])} />
              {imgs.timing === "manual" && (
                <label style={{ display: "block", marginTop: 10, color: "#d8dbf0", fontSize: 14 }}>
                  {imgs.seconds} s par image
                  <input type="range" min={0.5} max={15} step={0.5} value={imgs.seconds} onChange={(e) => set("seconds", Number(e.target.value))} style={{ width: "100%" }} />
                </label>
              )}
            </Field>
          </div>

          {/* Aperçu du rendu */}
          <div style={{ ...previewBox, width: vertical ? 220 : "100%", aspectRatio: vertical ? "9 / 16" : "16 / 9" }}>
            {images[0] ? (
              <EditedImage url={images[0].url} edit={imgs.edits[images[0].id] || EDIT_DEFAULT} filterCss={filter.css} />
            ) : (
              <span style={small}>Aperçu de ta première image</span>
            )}
            {filter.vignette && <span style={vignette} />}
            {logoUrl && <img src={logoUrl} alt="Logo" style={{ ...logoPreview, ...logoSpot(imgs.logoPlace) }} />}
          </div>
        </div>
      </Panel>

      {/* 04 · Logo */}
      <Panel num="04" title="Logo ou filigrane" hint="Ton logo reste affiché dans un coin pendant toute la vidéo (PNG transparent conseillé).">
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
          <button style={bigButton} onClick={() => logoInput.current?.click()}>{imgs.logo ? "Changer de logo" : "＋ Ajouter un logo"}</button>
          {imgs.logo && (
            <>
              <span style={small}>{imgs.logo.name}</span>
              <LogoCutButton logo={imgs.logo} onChange={(file) => set("logo", file)} />
              <button style={chip} onClick={() => set("logo", null)}>Retirer</button>
            </>
          )}
          <input
            ref={logoInput}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file && isImage(file) && file.size <= MAX_SIZE) set("logo", file);
              else if (file) setNotice("Logo refusé : PNG, JPG ou WEBP de 15 Mo maximum.");
            }}
          />
        </div>
        {imgs.logo && (
          <div style={{ marginTop: 12 }}>
            <Chips options={LOGO_PLACES.map((p) => [p.id, p.label])} value={imgs.logoPlace} onPick={(v) => set("logoPlace", v as LogoPlace)} />
          </div>
        )}
      </Panel>

      {/* 05 · Images indépendantes */}
      <Panel num="05" title="Images indépendantes" hint="Un personnage ou un objet qui entre à l'écran depuis le côté que tu choisis, avec ou sans son fond.">
        <CutoutsPanel format={format} cutouts={imgs.cutouts ?? []} setCutouts={(cutouts) => set("cutouts", cutouts)} />
      </Panel>

      {/* Aperçu en grand */}
      {zoom !== null && images[zoom] && (
        <div style={overlay} onClick={() => setZoom(null)} role="dialog" aria-label="Aperçu de l'image">
          <img src={images[zoom].url} alt={images[zoom].name} style={{ maxWidth: "90vw", maxHeight: "80vh", borderRadius: 12, filter: filter.css }} />
          <p style={{ color: "#fff", marginTop: 12 }}>
            Image {zoom + 1} / {images.length} · ← → pour naviguer · Échap pour fermer
          </p>
        </div>
      )}

      {/* Ma bibliothèque */}
      {library && (
        <div style={overlay} onClick={closeLibrary} role="dialog" aria-label="Ma bibliothèque">
          <div style={libraryBox} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <strong style={{ fontSize: 18 }}>🗂️ Ma bibliothèque</strong>
              <button style={chip} onClick={closeLibrary}>Fermer</button>
            </div>
            {library.length === 0 ? (
              <p style={small}>Ta bibliothèque est vide. Les images que tu importes y sont gardées automatiquement.</p>
            ) : (
              <>
                <p style={{ ...small, marginBottom: 10 }}>Clique sur une image pour l'ajouter à ta vidéo.</p>
                <div style={thumbs}>
                  {library.map((item) => (
                    <figure key={item.id} style={thumb}>
                      <button
                        style={thumbImage}
                        aria-label={`Ajouter ${item.name}`}
                        onClick={() => add([new File([item.blob], item.name, { type: item.type })], true)}
                      >
                        <img src={item.url} alt={item.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                      </button>
                      <button style={{ ...badge, right: 6, cursor: "pointer" }} aria-label={`Supprimer ${item.name} de la bibliothèque`} onClick={() => removeFromLibrary(item.id)}>
                        🗑
                      </button>
                    </figure>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/* ---------- Petits morceaux d'interface ---------- */

function Panel({ num, title, hint, side, children }: { num: string; title: string; hint: string; side?: ReactNode; children: ReactNode }) {
  return (
    <div style={panel}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 14 }}>
        <span style={miniNum}>{num}</span>
        <div style={{ flex: 1 }}>
          <strong>{title}</strong>
          <small style={small}>{hint}</small>
        </div>
        {side}
      </div>
      {children}
    </div>
  );
}

function SourceCard({ icon, title, text, selected, soon }: { icon: string; title: string; text: string; selected?: boolean; soon?: boolean }) {
  return (
    <button style={{ ...card, ...(selected ? cardOn : {}), ...(soon ? { opacity: 0.55, cursor: "not-allowed" } : {}) }} disabled={soon} aria-pressed={Boolean(selected)}>
      <span style={iconBox} aria-hidden="true">{icon}</span>
      <span style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <strong>{title}</strong>
        <small style={{ color: "#a5a8c0", fontSize: 12 }}>{text}</small>
      </span>
      {soon && <em style={soonTag}>Bientôt</em>}
    </button>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p style={{ margin: "0 0 8px", color: "#d8dbf0", fontWeight: 600, fontSize: 14 }}>{label}</p>
      {children}
    </div>
  );
}

function Chips({ options, value, onPick }: { options: string[][]; value: string; onPick: (v: string) => void }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      {options.map(([id, label]) => (
        <button key={id} style={{ ...chip, ...(value === id ? chipOn : {}) }} aria-pressed={value === id} onClick={() => onPick(id)}>
          {label}
        </button>
      ))}
    </div>
  );
}

// Filtre CSS d'un réglage d'image (aperçu)
function editCss(e: ImageEdit) {
  return `brightness(${e.brightness}%) contrast(${e.contrast}%) saturate(${e.saturation}%) grayscale(${e.gray}%)`;
}

// Aperçu d'une image réglée : même cadrage que dans la vidéo
export function EditedImage({ url, edit, filterCss }: { url: string; edit: ImageEdit; filterCss: string }) {
  const filter = `${filterCss === "none" ? "" : filterCss} ${editCss(edit)}`;
  const scale = edit.zoom / 100;
  const box: CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%" };
  if (edit.fit === "cover") {
    return (
      <img src={url} alt="" style={{ ...box, objectFit: "cover", objectPosition: `${edit.x}% ${edit.y}%`, transform: `scale(${scale})`, transformOrigin: `${edit.x}% ${edit.y}%`, filter }} />
    );
  }
  return (
    <>
      {edit.fit === "blur" ? (
        <img src={url} alt="" style={{ ...box, objectFit: "cover", filter: `${filter} blur(18px) brightness(0.85)`, transform: "scale(1.1)" }} />
      ) : (
        <span style={{ ...box, background: "#000" }} />
      )}
      <img src={url} alt="" style={{ ...box, objectFit: "contain", objectPosition: `${edit.x}% ${edit.y}%`, transform: `scale(${scale})`, transformOrigin: `${edit.x}% ${edit.y}%`, filter }} />
    </>
  );
}

function EditSlider({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <label style={{ display: "block", marginTop: 12, color: "#d8dbf0", fontSize: 13 }}>
      {label} · <b style={{ color: "#6fe7c8" }}>{value}%</b>
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ width: "100%" }} />
    </label>
  );
}

function logoSpot(place: LogoPlace): CSSProperties {
  const [v, h] = place.split("-");
  return { [v]: "6%", [h]: "4%" } as CSSProperties;
}

/* ---------- Styles ---------- */

const panel: CSSProperties = {
  marginTop: 16, padding: 18, background: "rgba(10,12,26,0.55)",
  border: "1px solid rgba(139,108,247,0.25)", borderRadius: 16, color: "#fff",
};
const miniNum: CSSProperties = {
  display: "grid", width: 32, height: 32, flex: "none", placeItems: "center", background: "rgba(139,108,247,0.15)",
  border: "1px solid rgba(139,108,247,0.35)", borderRadius: 9, color: "#cbb9ff", fontSize: 11, fontWeight: 700,
};
const small: CSSProperties = { display: "block", marginTop: 4, color: "#a5a8c0", fontSize: 12.5 };
const grid3: CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 };
const card: CSSProperties = {
  position: "relative", display: "flex", alignItems: "center", gap: 12, padding: "18px 16px", textAlign: "left",
  background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 16,
  color: "#fff", font: "inherit", cursor: "pointer",
};
const cardOn: CSSProperties = {
  background: "linear-gradient(150deg, rgba(118,90,240,0.32), rgba(60,80,200,0.12))",
  borderColor: "rgba(160,135,255,0.95)", boxShadow: "0 0 0 1px rgba(160,135,255,0.35)",
};
const iconBox: CSSProperties = {
  display: "grid", width: 38, height: 38, flex: "none", placeItems: "center",
  background: "rgba(255,255,255,0.07)", borderRadius: 10, fontSize: 16,
};
const soonTag: CSSProperties = {
  position: "absolute", top: 10, right: 10, padding: "2px 8px", background: "rgba(118,90,240,0.25)",
  borderRadius: 999, color: "#cbb9ff", fontSize: 10.5, fontStyle: "normal", fontWeight: 700,
};
const linkButton: CSSProperties = {
  display: "block", marginTop: 6, padding: 0, background: "none", border: "none", color: "#a996ff",
  fontSize: 13, cursor: "pointer", textAlign: "left",
};
const counter: CSSProperties = {
  padding: "6px 12px", border: "1px solid rgba(139,108,247,0.4)", borderRadius: 999,
  color: "#cbb9ff", fontSize: 13, fontWeight: 700,
};
const dropZone: CSSProperties = {
  display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 16, padding: 16,
  border: "1px dashed rgba(160,135,255,0.45)", borderRadius: 14, transition: "background 0.15s",
};
const dropOn: CSSProperties = { background: "rgba(118,90,240,0.18)", borderColor: "#a996ff" };
const bigButton: CSSProperties = {
  minWidth: 190, padding: "12px 18px", font: "inherit", fontWeight: 700, color: "#fff", cursor: "pointer",
  background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.15)", borderRadius: 12,
};
const toolbar: CSSProperties = { display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10, margin: "16px 0 10px" };
const chip: CSSProperties = {
  padding: "7px 14px", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.12)",
  borderRadius: 999, color: "#d8dbf0", fontSize: 13.5, cursor: "pointer",
};
const chipOn: CSSProperties = { background: "rgba(118,90,240,0.3)", borderColor: "rgba(160,135,255,0.95)", color: "#fff" };
const thumbs: CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))", gap: 12 };
const thumb: CSSProperties = { position: "relative", margin: 0, aspectRatio: "1", overflow: "hidden", borderRadius: 12, border: "1px solid rgba(255,255,255,0.1)", background: "#000" };
const thumbImage: CSSProperties = { display: "block", width: "100%", height: "100%", padding: 0, border: "none", background: "none", cursor: "zoom-in" };
const badge: CSSProperties = {
  position: "absolute", top: 6, display: "grid", minWidth: 24, height: 24, placeItems: "center", padding: "0 4px",
  background: "rgba(0,0,0,0.7)", border: "none", borderRadius: 8, color: "#fff", fontSize: 12,
};
const arrows: CSSProperties = { position: "absolute", bottom: 6, left: 6, right: 6, display: "flex", justifyContent: "space-between" };
const arrow: CSSProperties = { width: 28, height: 24, background: "rgba(0,0,0,0.7)", border: "none", borderRadius: 7, color: "#fff", fontSize: 11, cursor: "pointer" };
const thumbOn: CSSProperties = { borderColor: "#35d6b0", boxShadow: "0 0 0 2px rgba(53,214,176,0.5)" };
const editor: CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 18, marginTop: 16, alignItems: "start" };
const editPreview: CSSProperties = {
  position: "relative", overflow: "hidden", margin: "0 auto", maxWidth: "100%", background: "#000",
  border: "1px solid rgba(255,255,255,0.1)", borderRadius: 14,
};
const editPanel: CSSProperties = {
  padding: 16, background: "rgba(255,255,255,0.03)", border: "1px solid rgba(139,108,247,0.3)", borderRadius: 14,
};
const fitButton: CSSProperties = {
  padding: "12px 6px", font: "inherit", fontSize: 12.5, fontWeight: 700, color: "#fff", cursor: "pointer", lineHeight: 1.3,
  background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 12,
};
const previewBox: CSSProperties = {
  position: "relative", display: "grid", placeItems: "center", margin: "0 auto", maxWidth: "100%", overflow: "hidden",
  background: "#000", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 14,
};
const vignette: CSSProperties = { position: "absolute", inset: 0, boxShadow: "inset 0 0 70px 20px rgba(0,0,0,0.75)", pointerEvents: "none" };
const logoPreview: CSSProperties = { position: "absolute", height: "12%", maxWidth: "40%", objectFit: "contain" };
const overlay: CSSProperties = {
  position: "fixed", inset: 0, zIndex: 50, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
  background: "rgba(4,5,12,0.88)", backdropFilter: "blur(6px)",
};
const libraryBox: CSSProperties = {
  width: "min(900px, 92vw)", maxHeight: "80vh", overflowY: "auto", padding: 20, color: "#fff",
  background: "#151829", border: "1px solid rgba(160,135,255,0.5)", borderRadius: 18,
};

export default ImagesStep;

// Logo : on l'entoure d'une marge transparente pour qu'il reste petit et décollé du bord dans la vidéo
export async function padLogo(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const size = 400;
  const scale = Math.min((size * 0.55) / bitmap.height, (size * 1.2) / bitmap.width);
  const w = bitmap.width * scale;
  const h = bitmap.height * scale;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w + size * 0.4);
  canvas.height = size;
  canvas.getContext("2d")?.drawImage(bitmap, (canvas.width - w) / 2, (size - h) / 2, w, h);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Logo illisible."))), "image/png"));
}