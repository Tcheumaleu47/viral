import { useEffect, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import type { Format, MediaItem, Platform } from "../../types";
import { LEVELS, analyzeScript } from "./scriptAnalysis";
import type { ScriptMode } from "./shared";
import type { SubtitleSettings } from "./SubtitleStep";
import type { AudioSettings } from "./MusicStep";
import type { ImageSettings } from "./ImagesStep";
import { FILTERS } from "./ImagesStep";
import type { ScenePlan } from "./ScenesStep";

// Récapitulatif du Montage : tous les choix faits dans les étapes, avec un bouton « Modifier »

export type RecapStage = "format" | "script" | "voice" | "subtitles" | "audio" | "media" | "scenes";

interface MontageRecapProps {
  format: Format;
  platform?: Platform;
  script: string;
  mode: ScriptMode;
  voiceURI: string;
  rate: number;
  subs: SubtitleSettings;
  audio: AudioSettings;
  imgs: ImageSettings;
  plan: ScenePlan;
  media: MediaItem[];
  onEdit: (stage: RecapStage) => void;
}

const STYLE_NAMES: Record<SubtitleSettings["style"], string> = { none: "Aucun", classic: "Classique", capcut: "Style CapCut", karaoke: "Karaoké", word: "Mot par mot" };
const ANIM_NAMES: Record<SubtitleSettings["anim"], string> = { pop: "Pop", fade: "Fondu", slide: "Glissement", bounce: "Rebond", shake: "Secousse", zoom: "Zoom", none: "Sans animation" };
const SCENE_STYLES: Record<string, string> = { burst: "rafale", slideshow: "diaporama", slowzoom: "zoom lent" };
const MAIN_NAMES: Record<ScenePlan["main"], string> = { cinematic: "Cinématique", rhythm: "Rythmé", fixed: "Fixe", cinematic2: "Épique", rhythm2: "Impact", fixed2: "Pulse" };
const TRANSITIONS: Record<ScenePlan["transition"], string> = { cut: "coupe nette", fade: "fondu", flash: "flash blanc" };

function MontageRecap({ format, platform, script, mode, voiceURI, rate, subs, audio, imgs, plan, media, onEdit }: MontageRecapProps) {
  const narrated = mode !== "none" && script.trim().length > 0;
  const words = narrated ? script.trim().split(/\s+/).length : 0;
  const seconds = narrated ? Math.round(((words / 150) * 60) / rate + 1) : 0;
  const voice = voiceURI.startsWith("local:") ? voiceURI.slice(6) : "";
  const images = media.filter((m) => m.kind === "image").length;
  const analysis = narrated ? analyzeScript(script, platform ?? "TikTok", rate) : null;
  const cutouts = imgs.cutouts ?? [];
  const hooks = subs.hooks ?? [];

  // Nom de la voix ElevenLabs (la liste est déjà en mémoire sur le serveur)
  const [elevenName, setElevenName] = useState("");
  useEffect(() => {
    if (!voice.startsWith("el:")) return;
    let alive = true;
    fetch("/api/eleven/voices")
      .then((r) => r.json())
      .then((data: { voices?: { id: string; name: string }[] }) => {
        const found = data.voices?.find((v) => "el:" + v.id === voice);
        if (alive) setElevenName(found ? found.name.split(/\s+[-–—|(]/)[0] : "");
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [voice]);
  const voiceName = voice.startsWith("el:") ? `${elevenName || "Voix"} (ElevenLabs)` : voice || "par défaut";
  const filter = FILTERS.find((f) => f.id === imgs.filter)?.label ?? "Naturel";
  const edited = Object.keys(imgs.edits).length;
  const scenes = (["hook", "develop", "highlight"] as const)
    .filter((k) => plan[k].on)
    .map((k) => `${{ hook: "Accroche", develop: "Développement", highlight: "Mise en valeur" }[k]} (${plan[k].seconds} s, ${SCENE_STYLES[plan[k].style]})`);
  const music =
    audio.sound === "none" ? "Sans musique"
    : audio.sound === "file" ? `Ma musique : ${audio.file?.name ?? "aucun fichier"}`
    : `${audio.sound === "ambiance" ? "Ambiance" : "Musique Viral"} : ${audio.track.replace(/\.[^.]+$/, "").replace(/^(Ambiance|Viral) - /, "") || "par défaut"}`;

  return (
    <section className="wizard-card">
      <header className="wizard-card-head">
        <span className="wizard-num">09</span>
        <div>
          <h2>Montage</h2>
          <p>Voici tous tes choix. Vérifie-les, regarde l'aperçu, puis génère ta vidéo.</p>
        </div>
      </header>

      <div style={grid}>
        <Card icon="📐" title="Format" onEdit={() => onEdit("format")}>
          {format === "9:16" ? "Vertical 9:16 (TikTok, Reels, Shorts)" : "Horizontal 16:9 (YouTube)"}
        </Card>
        <Card icon="📝" title="Script" onEdit={() => onEdit("script")}>
          {narrated ? (
            <>
              {words} mots · environ {seconds} s
              <em style={quote}>« {script.trim().slice(0, 90)}{script.trim().length > 90 ? "…" : ""} »</em>
              {analysis && (
                <span style={{ ...sub, color: LEVELS[analysis.level].color, fontWeight: 700 }}>
                  {LEVELS[analysis.level].emoji} Analyse : {analysis.score}/100 · {LEVELS[analysis.level].label}
                </span>
              )}
            </>
          ) : "Sans texte"}
        </Card>
        <Card icon="🗣️" title="Voix" onEdit={() => onEdit("voice")}>
          {narrated ? `${voiceName} · vitesse ${rate}` : "Pas de voix (sans texte)"}
        </Card>
        <Card icon="💬" title="Sous-titres" onEdit={() => onEdit("subtitles")}>
          {subs.style === "none" || !narrated ? "Sans sous-titres" : (
            <>
              {STYLE_NAMES[subs.style]} · {ANIM_NAMES[subs.anim]} · {subs.size} %
              <span style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6 }}>
                <Dot color={subs.color} /> <Dot color={subs.highlight} /> <span style={{ fontFamily: `"${subs.font}", sans-serif` }}>{subs.font}</span>
                {subs.box && <span>· bulle</span>}
                {subs.marks.some(Boolean) && <span>· mots mis en forme</span>}
              </span>
            </>
          )}
          {subs.introHook?.on && (
            <span style={sub}>
              🎬 Hook d'intro « {(subs.introHook.text.trim() || script.trim().split(/\s+/).slice(0, 3).join(" ")).toLocaleUpperCase("fr-FR")} » ·{" "}
              {subs.introHook.effect === "boom" ? "boom sur le beat" : "doux"} ·{" "}
              {subs.introHook.length === "auto" ? "jusqu'au démarrage de la musique" : `${subs.introHook.length} temps`}
              {subs.introHook.subtitles ? " · avec sous-titres" : " · sans sous-titres"}
            </span>
          )}
          {hooks.length > 0 && (
            <span style={sub}>
              🪝 {hooks.length} effet(s) d'accroche :{" "}
              {hooks
                .map((h) => `${script.trim().split(/\s+/)[h.word] ?? "?"} (${h.target === "image" ? "image" : h.target === "letters" ? "lettres" : "mot"}, ${h.effect === "boom" ? "boom" : "doux"})`)
                .join(", ")}
            </span>
          )}
        </Card>
        <Card icon="🎵" title="Audio / Musique" onEdit={() => onEdit("audio")}>
          {music}
          {audio.sound !== "none" && <span style={sub}>Musique {audio.musicVolume} % · voix {audio.voiceVolume} %</span>}
        </Card>
        <Card icon="🖼️" title="Images" onEdit={() => onEdit("media")}>
          {images} importées · {imgs.count} dans la vidéo
          <span style={sub}>Filtre {filter}{edited ? ` · ${edited} image(s) retouchée(s)` : ""}{imgs.logo ? (imgs.logo.name.startsWith("detoure") ? " · logo détouré" : " · logo") : ""}</span>
          {cutouts.length > 0 && (
            <span style={sub}>
              🧍 {cutouts.length} image(s) indépendante(s)
              {cutouts.some((c) => c.cut) ? ` · ${cutouts.filter((c) => c.cut).length} détourée(s)` : ""}
            </span>
          )}
        </Card>
        <Card icon="🎬" title="Scènes" onEdit={() => onEdit("scenes")}>
          {scenes.length ? scenes.join(" · ") : "Pas de scène d'ouverture"}
          <span style={sub}>
            Vidéo principale : {MAIN_NAMES[plan.main]} · transition {TRANSITIONS[plan.transition]}
            {plan.hookText.trim() ? ` · « ${plan.hookText.trim()} »` : ""}
          </span>
        </Card>
      </div>
    </section>
  );
}

function Card({ icon, title, onEdit, children }: { icon: string; title: string; onEdit: () => void; children: ReactNode }) {
  return (
    <div style={card}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
        <span aria-hidden="true">{icon}</span>
        <strong style={{ flex: 1 }}>{title}</strong>
        <span style={{ color: "#35d6b0", fontSize: 13 }}>✓</span>
        <button style={edit} onClick={onEdit}>Modifier</button>
      </div>
      <div style={{ color: "#d8dbf0", fontSize: 13.5, lineHeight: 1.45 }}>{children}</div>
    </div>
  );
}

function Dot({ color }: { color: string }) {
  return <span style={{ display: "inline-block", width: 14, height: 14, borderRadius: "50%", background: color, border: "1px solid rgba(255,255,255,0.4)" }} />;
}

const grid: CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 };
const card: CSSProperties = {
  padding: 14, background: "rgba(10,12,26,0.55)", border: "1px solid rgba(139,108,247,0.25)", borderRadius: 14, color: "#fff",
};
const edit: CSSProperties = {
  padding: "5px 11px", background: "rgba(118,90,240,0.2)", border: "1px solid rgba(160,135,255,0.6)", borderRadius: 999,
  color: "#e5dcff", fontSize: 12.5, cursor: "pointer",
};
const quote: CSSProperties = { display: "block", marginTop: 6, color: "#a5a8c0", fontSize: 12.5 };
const sub: CSSProperties = { display: "block", marginTop: 4, color: "#a5a8c0", fontSize: 12.5 };

export default MontageRecap;