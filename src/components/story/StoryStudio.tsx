import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { VOICES } from "../steps/voices";
import StoryPreview from "./StoryPreview";
import { DEFAULTS, LOOKS, loadSettings } from "./settings";
import type { Picture, StorySettings } from "./settings";
import "./story.css";

interface Props {
  active: boolean;
  storageKey: string;
  onBack: () => void;
}

interface Job {
  id: string;
  status: "waiting" | "running" | "done" | "error";
  progress: number;
  error: string;
}

const IMAGE_TYPES = "image/png,image/jpeg,image/webp";

function makePicture(file: File): Picture {
  return { key: crypto.randomUUID(), file, url: URL.createObjectURL(file) };
}

async function readReply(response: Response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Le serveur a refusé la demande. Vérifie qu'il est bien lancé.");
  return data;
}

function StoryStudio({ active, storageKey, onBack }: Props) {
  const [s, setS] = useState<StorySettings>(() => loadSettings(storageKey));
  const [images, setImages] = useState<Picture[]>([]);
  const [intro, setIntro] = useState<Picture | null>(null);
  const [overlay, setOverlay] = useState<Picture | null>(null);
  const [musicFile, setMusicFile] = useState<Picture | null>(null);
  const [library, setLibrary] = useState<string[]>([]);
  const [job, setJob] = useState<Job | null>(null);
  const [sending, setSending] = useState("");
  const [message, setMessage] = useState("");
  const uploaded = useRef(new Map<string, string>()); // fichiers déjà envoyés
  const urls = useRef(new Set<string>());

  const set = <K extends keyof StorySettings>(key: K, value: StorySettings[K]) =>
    setS((current) => ({ ...current, [key]: value }));

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(s));
    } catch {
      // stockage indisponible
    }
  }, [s, storageKey]);

  useEffect(() => {
    if (!active) return;
    fetch("/api/story/music")
      .then(readReply)
      .then((data) => setLibrary(data.music))
      .catch(() => setLibrary([]));
  }, [active]);

  // Suivre la création de la vidéo
  const jobId = job?.id;
  const waiting = job?.status === "waiting" || job?.status === "running";
  useEffect(() => {
    if (!jobId || !waiting) return;
    let stopped = false;
    let timer = 0;
    async function check() {
      try {
        const response = await fetch(`/api/story/job/${jobId}`);
        if (response.status === 404 || response.status === 401) {
          const data = await response.json().catch(() => ({}));
          if (!stopped) setJob({ id: jobId!, status: "error", progress: 0, error: data.error || "Création perdue." });
          return;
        }
        const data = await readReply(response);
        if (!stopped) setJob({ id: jobId!, ...data });
      } catch {
        // coupure passagère : on réessaie
      }
      if (!stopped) timer = window.setTimeout(check, 1500);
    }
    check();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [jobId, waiting]);

  useEffect(() => {
    const created = urls.current;
    return () => created.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function keep(file: File) {
    const picture = makePicture(file);
    urls.current.add(picture.url);
    return picture;
  }

  function chosen(event: ChangeEvent<HTMLInputElement>) {
    const files: File[] = Array.from(event.target.files ?? []);
    event.target.value = "";
    return files;
  }

  function addImages(event: ChangeEvent<HTMLInputElement>) {
    const files = chosen(event);
    const room = 20 - images.length;
    setMessage(files.length > room ? "20 images maximum : les images en trop n'ont pas été ajoutées." : "");
    setImages((current) => [...current, ...files.slice(0, room).map(keep)]);
  }

  function single(setter: (value: Picture | null) => void) {
    return (event: ChangeEvent<HTMLInputElement>) => {
      const [file] = chosen(event);
      if (file) setter(keep(file));
    };
  }

  function move(index: number, step: number) {
    setImages((current) => {
      const next = [...current];
      const [item] = next.splice(index, 1);
      next.splice(index + step, 0, item);
      return next;
    });
  }

  async function send(picture: Picture) {
    const known = uploaded.current.get(picture.key);
    if (known) return known;
    const data = await readReply(await fetch("/api/story/upload", { method: "POST", body: picture.file }));
    uploaded.current.set(picture.key, data.id);
    return data.id as string;
  }

  async function create() {
    setMessage("");
    if (images.length === 0) return setMessage("Ajoute au moins une image.");
    if (s.voice && !s.script.trim()) return setMessage("Écris ton texte, ou choisis « Sans voix ».");
    if (s.sound === "file" && !musicFile) return setMessage("Choisis ton fichier son, ou « Aucun son ».");
    if (s.sound === "site" && !library.includes(s.libraryMusic)) return setMessage("Choisis un son du site.");

    setJob(null);
    try {
      const list = [...images, intro, overlay, s.sound === "file" ? musicFile : null];
      const ids: (string | null)[] = [];
      for (const [index, picture] of list.entries()) {
        setSending(`Envoi des fichiers ${index + 1}/${list.length}…`);
        ids.push(picture ? await send(picture) : null);
      }
      const [introId, overlayId, musicId] = ids.slice(images.length);
      const data = await readReply(
        await fetch("/api/story/render", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...s,
            voice: s.voice || null,
            images: ids.slice(0, images.length),
            intro: introId,
            music: musicId,
            libraryMusic: s.sound === "site" ? s.libraryMusic : null,
            overlay: overlayId
              ? { id: overlayId, start: s.overlayStart, fade: s.overlayFade, height: s.overlayHeight, x: s.overlayX, y: s.overlayY }
              : null,
          }),
        })
      );
      setJob({ id: data.id, status: "waiting", progress: 0, error: "" });
    } catch (error) {
      uploaded.current.clear(); // on renverra les fichiers au prochain essai
      setMessage(error instanceof TypeError ? "Le serveur ne répond pas. Lance « npm run server »." : (error as Error).message);
    } finally {
      setSending("");
    }
  }

  function slider(key: keyof StorySettings, label: string, min: number, max: number, step: number, unit = "") {
    return (
      <label className="story-slider">
        <span>
          {label} : <b>{String(s[key])}{unit}</b>
        </span>
        <input type="range" min={min} max={max} step={step} value={s[key] as number}
          onChange={(e) => set(key, Number(e.target.value) as never)} />
      </label>
    );
  }

  function select(key: keyof StorySettings, label: string, options: [string, string][]) {
    return (
      <label>
        <span>{label}</span>
        <select value={String(s[key])} onChange={(e) => set(key, e.target.value as never)}>
          {options.map(([value, text]) => (
            <option key={value} value={value}>{text}</option>
          ))}
        </select>
      </label>
    );
  }

  function check(key: keyof StorySettings, label: string) {
    return (
      <label className="story-check">
        <input type="checkbox" checked={Boolean(s[key])} onChange={(e) => set(key, e.target.checked as never)} />
        {label}
      </label>
    );
  }

  function filePicker(label: string, picture: Picture | null, setter: (value: Picture | null) => void, accept = IMAGE_TYPES) {
    return (
      <div className="story-file">
        <label>
          <span>{label}</span>
          <input type="file" accept={accept} onChange={single(setter)} />
        </label>
        {picture && (
          <p>
            {picture.file.name} <button type="button" onClick={() => setter(null)}>Retirer</button>
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="story">
      <button type="button" className="story-back" onClick={onBack}>← Types de vidéo</button>
      <h1>Récit en images</h1>
      <p className="story-note">
        Tes textes et réglages sont gardés dans ce navigateur. Les fichiers sont à ajouter de nouveau après un rechargement.
      </p>

      <div className="story-layout">
        <div className="story-form">
          <section>
            <h2>Texte et voix</h2>
            <label>
              <span>Titre animé du début</span>
              <input type="text" maxLength={80} value={s.title} onChange={(e) => set("title", e.target.value)} />
            </label>
            <label>
              <span>Ton récit</span>
              <textarea rows={8} maxLength={12000} value={s.script} onChange={(e) => set("script", e.target.value)} />
            </label>
            {select("voice", "Voix", [["", "Sans voix"], ...VOICES.map((v): [string, string] => [v.id, v.name])])}
            {s.voice ? (
              <>
                {slider("speed", "Vitesse", 0.5, 2, 0.1, "×")}
                {check("voiceAfterIntro", "La voix commence après l'introduction")}
                <p className="story-note">Avec une voix, la durée de la vidéo suit celle de la narration (10 minutes maximum).</p>
              </>
            ) : (
              <label>
                <span>Durée de la vidéo en secondes (600 = 10 minutes)</span>
                <input type="number" min={5} max={600} value={s.duration} onChange={(e) => set("duration", Number(e.target.value))} />
              </label>
            )}
          </section>

          <section>
            <h2>Images en boucle ({images.length}/20)</h2>
            <input type="file" accept={IMAGE_TYPES} multiple disabled={images.length >= 20} onChange={addImages} aria-label="Ajouter des images" />
            <div className="story-thumbs">
              {images.map((picture, index) => (
                <figure key={picture.key}>
                  <img src={picture.url} alt={`Image ${index + 1}`} />
                  <figcaption>
                    <button type="button" disabled={index === 0} onClick={() => move(index, -1)} aria-label="Avancer">◀</button>
                    <button type="button" onClick={() => setImages((c) => c.filter((p) => p.key !== picture.key))} aria-label="Retirer">✕</button>
                    <button type="button" disabled={index === images.length - 1} onClick={() => move(index, 1)} aria-label="Reculer">▶</button>
                  </figcaption>
                </figure>
              ))}
            </div>
            {slider("imageSeconds", "Temps par image", 0.3, 20, 0.1, " s")}
            {filePicker("Image d'introduction (facultative)", intro, setIntro)}
            {slider("introSeconds", "Durée de l'introduction", 0, 15, 0.5, " s")}
            {select("format", "Format", [["band", "Vertical avec scène au centre et bandes noires"], ["vertical", "Vertical plein écran"], ["wide", "Horizontal 16:9"]])}
            {select("fit", "Cadrage", [["cover", "Remplir (l'image peut être rognée)"], ["contain", "Image entière sur fond noir"]])}
          </section>

          <section>
            <h2>Couleurs</h2>
            <div className="story-looks">
              {LOOKS.map((item) => (
                <button type="button" key={item.name} onClick={() => set("look", { ...item.look })}
                  aria-pressed={JSON.stringify(item.look) === JSON.stringify(s.look)}>
                  {item.name}
                </button>
              ))}
            </div>
            {([["brightness", "Luminosité", -0.4, 0.2], ["contrast", "Contraste", 0.6, 2], ["saturation", "Intensité des couleurs", 0, 1.5]] as const).map(
              ([key, label, min, max]) => (
                <label className="story-slider" key={key}>
                  <span>{label} : <b>{s.look[key]}</b></span>
                  <input type="range" min={min} max={max} step={0.01} value={s.look[key]}
                    onChange={(e) => set("look", { ...s.look, [key]: Number(e.target.value) })} />
                </label>
              )
            )}
            <label className="story-check">
              <input type="checkbox" checked={s.look.vignette} onChange={(e) => set("look", { ...s.look, vignette: e.target.checked })} />
              Bords assombris
            </label>
          </section>

          <section>
            <h2>Image qui apparaît progressivement</h2>
            <p className="story-note">Elle reste au-dessus des autres jusqu'à la fin. Un PNG transparent donne un personnage détouré.</p>
            {filePicker("Image indépendante (facultative)", overlay, setOverlay)}
            {overlay && (
              <>
                {slider("overlayStart", "Apparaît à", 0, 600, 0.5, " s")}
                {slider("overlayFade", "Durée de l'apparition", 0, 15, 0.5, " s")}
                {slider("overlayHeight", "Taille", 20, 100, 1, " %")}
                {select("overlayX", "Position horizontale", [["left", "Gauche"], ["center", "Centre"], ["right", "Droite"]])}
                {select("overlayY", "Position verticale", [["bottom", "Bas"], ["center", "Milieu"], ["top", "Haut"]])}
              </>
            )}
          </section>

          <section>
            <h2>Son et sous-titres</h2>
            {select("sound", "Fond sonore", [["none", "Aucun son"], ["site", "Son du site"], ["file", "Mon propre son"]])}
            {s.sound === "site" &&
              (library.length ? (
                <>
                  {select("libraryMusic", "Sons du site", [["", "Choisir…"], ...library.map((n): [string, string] => [n, n])])}
                  {library.includes(s.libraryMusic) && (
                    <audio controls src={`/api/story/music/${encodeURIComponent(s.libraryMusic)}`} />
                  )}
                </>
              ) : (
                <p className="story-note">Aucun son pour l'instant. Place les fichiers dans server/assets/music/.</p>
              ))}
            {s.sound === "file" && (
              <>
                {filePicker("Fichier MP3, WAV, OGG ou M4A (60 Mo maximum)", musicFile, setMusicFile, ".mp3,.wav,.ogg,.m4a,audio/*")}
                {musicFile && <audio controls src={musicFile.url} />}
                <p className="story-note">Utilise un son que tu as le droit de publier.</p>
              </>
            )}
            {s.sound !== "none" && slider("musicVolume", "Volume du fond sonore", 0, 100, 5, " %")}
            {s.voice && slider("voiceVolume", "Volume de la voix", 0, 200, 5, " %")}
            {check("subtitles", "Afficher les sous-titres")}
            {s.subtitles && (
              <>
                {check("uppercase", "En majuscules")}
                {slider("subtitleSize", "Taille des sous-titres", 60, 160, 5, " %")}
              </>
            )}
          </section>
          <button type="button" className="story-reset" onClick={() => window.confirm("Remettre les réglages et le texte à zéro ?") && setS(DEFAULTS)}>
            Réinitialiser les réglages
          </button>
        </div>

        <aside className="story-side">
          <StoryPreview active={active} settings={s} images={images} intro={intro} overlay={overlay} />
          <button type="button" className="kv-primary" disabled={Boolean(sending) || waiting} onClick={create}>
            {sending || (waiting ? "Création en cours…" : "Créer la vidéo MP4")}
          </button>
          {message && <p className="story-error" role="alert">{message}</p>}
          {waiting && job && (
            <div aria-live="polite">
              <progress max={100} value={job.progress} />
              <p>{job.status === "waiting" ? "En file d'attente" : `${job.progress} %`}</p>
            </div>
          )}
          {job?.status === "error" && <p className="story-error" role="alert">{job.error}</p>}
          {job?.status === "done" && (
            <div className="story-result">
              <p>✓ Ta vidéo est prête.</p>
              {active && <video controls src={`/api/story/video/${job.id}`} />}
              <a className="kv-primary" href={`/api/story/video/${job.id}`} download="video-viral.mp4">Télécharger le MP4</a>
              <p className="story-note">Télécharge-la maintenant : elle n'est pas conservée durablement.</p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

export default StoryStudio;
