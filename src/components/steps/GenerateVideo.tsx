import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import type { Format, MediaItem } from "../../types";
import type { ScriptMode } from "./shared";
import type { SubtitleSettings } from "./SubtitleStep";
import type { AudioSettings } from "./MusicStep";
import { EDIT_DEFAULT, FILTERS, padLogo } from "./ImagesStep";
import type { ImageSettings } from "./ImagesStep";
import type { ScenePlan } from "./ScenesStep";
import { getFile } from "./flowStore";

// Bouton « Générer la vidéo » : envoie tout au serveur, qui fabrique le MP4
interface GenerateVideoProps {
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

interface Job {
  id: string;
  status: "waiting" | "running" | "done" | "error";
  progress: number;
  error: string;
}

async function readReply(response: Response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Le serveur a refusé la demande.");
  return data;
}

function GenerateVideo({ script, mode, voiceURI, rate, format, media, subs, audio, imgs, plan }: GenerateVideoProps) {
  const [job, setJob] = useState<Job | null>(null);
  const [sending, setSending] = useState("");
  const [message, setMessage] = useState("");

  const images = media.filter((item) => item.kind === "image");
  const narrated = mode !== "none" && script.trim().length > 0;
  const voice = voiceURI.startsWith("local:") ? voiceURI.slice(6) : "morphee";

  // Suivi de la fabrication toutes les 1,5 secondes
  const jobId = job?.id;
  const working = job?.status === "waiting" || job?.status === "running";
  useEffect(() => {
    if (!jobId || !working) return;
    let stopped = false;
    let timer = 0;
    async function check() {
      try {
        const data = await readReply(await fetch(`/api/story/job/${jobId}`));
        if (!stopped) setJob({ id: jobId!, ...data });
      } catch (error) {
        if (!stopped) setJob({ id: jobId!, status: "error", progress: 0, error: (error as Error).message });
        return;
      }
      if (!stopped) timer = window.setTimeout(check, 1500);
    }
    check();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [jobId, working]);

  async function generate() {
    setMessage("");
    if (images.length === 0) return setMessage("Ajoute au moins une image à l'étape Images.");
    setJob(null);
    try {
      // 1. Envoi des images
      const ids: string[] = [];
      for (const [i, item] of images.slice(0, imgs.count).entries()) {
        setSending(`Envoi des images ${i + 1}/${Math.min(images.length, imgs.count)}…`);
        const file = await (await fetch(item.url)).blob();
        const data = await readReply(await fetch("/api/story/upload", { method: "POST", body: file }));
        ids.push(data.id);
      }

      // Musique importée par l'utilisateur
      let musicId: string | null = null;
      if (audio.sound === "file") {
        if (!audio.file) throw new Error("Choisis ton fichier de musique à l'étape Audio, ou une autre option.");
        setSending("Envoi de la musique…");
        musicId = (await readReply(await fetch("/api/story/upload", { method: "POST", body: audio.file }))).id;
      }

      // Logo (avec une marge transparente pour rester petit)
      let logoId: string | null = null;
      if (imgs.logo) {
        setSending("Envoi du logo…");
        logoId = (await readReply(await fetch("/api/story/upload", { method: "POST", body: await padLogo(imgs.logo) }))).id;
      }

      // Images indépendantes (détourées ou non)
      const cutoutList: Record<string, unknown>[] = [];
      for (const c of imgs.cutouts ?? []) {
        const file = await getFile(`cutout-${c.id}`).catch(() => undefined);
        if (!file) continue;
        setSending("Envoi des images indépendantes…");
        const id = (await readReply(await fetch("/api/story/upload", { method: "POST", body: file }))).id;
        cutoutList.push({ image: id, entrance: c.entrance, x: c.x, y: c.y, height: c.height, start: c.start, duration: c.duration, speed: c.speed, tint: c.tint ?? "none" });
      }

      // Toutes les places d'images sont remplies : les images se répètent si besoin
      const used = images.slice(0, imgs.count);
      const slots = Array.from({ length: imgs.count }, (_, i) => ids[i % ids.length]);

      // 2. Durée de chaque image : la narration est partagée entre les images
      const words = narrated ? script.trim().split(/\s+/).length : 0;
      const total = narrated ? (words / 150) * 60 / rate + 1 : 30;
      const imageSeconds = imgs.timing === "manual" ? imgs.seconds : Math.min(20, Math.max(0.3, total / slots.length));

      // Effets d'accroche : on envoie leurs images (détourées ou non)
      const hookList: { word: number; target: string; effect: string; seconds: number; image: string | null }[] = [];
      for (const h of narrated ? subs.hooks ?? [] : []) {
        let image: string | null = null;
        if (h.target === "image") {
          const file = h.image ? await getFile(h.image).catch(() => undefined) : undefined;
          if (!file) continue; // pas d'image : cet effet est ignoré
          setSending("Envoi des images d'accroche…");
          image = (await readReply(await fetch("/api/story/upload", { method: "POST", body: file }))).id;
        }
        hookList.push({ word: h.word, target: h.target, effect: h.effect, seconds: h.seconds, image });
      }

      // 3. Lancement de la fabrication
      setSending("Lancement…");
      const data = await readReply(
        await fetch("/api/story/render", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: "",
            script: narrated ? script : "",
            voice: narrated ? voice : null,
            speed: rate,
            duration: 30,
            images: slots,
            cutouts: cutoutList,
            plan,
            edits: slots.map((_, i) => imgs.edits[used[i % used.length].id] ?? EDIT_DEFAULT),
            introSeconds: 0,
            imageSeconds,
            format: format === "9:16" ? "vertical" : "wide",
            fit: imgs.fit,
            look: (FILTERS.find((f) => f.id === imgs.filter) ?? FILTERS[0]).look,
            overlay: logoId
              ? { id: logoId, start: 0, fade: 0, height: 20, x: imgs.logoPlace.endsWith("left") ? "left" : "right", y: imgs.logoPlace.startsWith("top") ? "top" : "bottom" }
              : null,
            subtitles: narrated && subs.style !== "none",
            subtitleStyle: subs.style,
            uppercase: subs.uppercase,
            subtitleSize: subs.size,
            subtitleFont: subs.font,
            subtitleColor: subs.color,
            highlightColor: subs.highlight,
            subtitleAnim: subs.anim,
            subtitleAlign: subs.align ?? "center",
            subtitlePlace: subs.place ?? "bottom",
            subtitleBox: subs.box,
            boxColor: subs.boxColor,
            boxOpacity: subs.boxOpacity,
            wordMarks: subs.marks,
            subtitleHooks: hookList,
            introHook: subs.introHook?.on ? subs.introHook : null,
            music: musicId,
            libraryMusic: audio.sound === "site" || audio.sound === "ambiance" ? audio.track || null : null,
            musicVolume: audio.sound === "none" ? 0 : audio.musicVolume,
            voiceVolume: audio.voiceVolume,
          }),
        })
      );
      setJob({ id: data.id, status: "waiting", progress: 0, error: "" });
    } catch (error) {
      setMessage(error instanceof TypeError ? "Le serveur ne répond pas. Lance « npm run server »." : (error as Error).message);
    } finally {
      setSending("");
    }
  }

  return (
    <section className="wizard-card" style={{ marginTop: 20 }}>
      <header className="wizard-card-head">
        <span className="wizard-num">🎬</span>
        <div>
          <h2>Générer la vidéo</h2>
          <p>Voix, images et sous-titres assemblés dans un fichier MP4.</p>
        </div>
      </header>

      {media.length > images.length && (
        <p style={note}>Les vidéos importées ne sont pas encore utilisées : seules tes images le sont.</p>
      )}

      <button style={button} disabled={Boolean(sending) || working} onClick={generate}>
        {sending || (working ? "Création en cours…" : "🎬 Générer ma vidéo")}
      </button>

      {message && <p style={{ ...note, color: "#ff9a9a" }}>{message}</p>}

      {working && (
        <div style={{ marginTop: 14 }}>
          <div style={bar}>
            <span style={{ ...fill, width: `${job!.progress}%` }} />
          </div>
          <p style={note}>{job!.status === "waiting" ? "En file d'attente…" : `${job!.progress} %`}</p>
        </div>
      )}

      {job?.status === "error" && <p style={{ ...note, color: "#ff9a9a" }}>{job.error}</p>}

      {job?.status === "done" && (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, marginTop: 16 }}>
          <p style={{ fontWeight: 700 }}>🎉 Ta vidéo est prête !</p>
          <video controls src={`/api/story/video/${job.id}`} style={{ maxWidth: "100%", maxHeight: 520, borderRadius: 12, background: "#000" }} />
          <a style={button} href={`/api/story/video/${job.id}`} download="video-viral.mp4">
            ⬇ Télécharger le MP4
          </a>
        </div>
      )}
    </section>
  );
}

const button: CSSProperties = {
  display: "inline-flex", justifyContent: "center", padding: "14px 24px", border: "none", borderRadius: 14,
  background: "linear-gradient(135deg, #7c5cf5, #5b7bf0)", color: "#fff", font: "inherit", fontWeight: 700,
  textDecoration: "none", cursor: "pointer",
};
const note: CSSProperties = { marginTop: 10, color: "#a5a8c0", fontSize: 14 };
const bar: CSSProperties = { height: 10, overflow: "hidden", borderRadius: 999, background: "rgba(255,255,255,0.08)" };
const fill: CSSProperties = { display: "block", height: "100%", background: "linear-gradient(90deg, #35d6b0, #8b6cf7)", transition: "width 0.6s" };

export default GenerateVideo;