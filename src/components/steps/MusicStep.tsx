import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, CSSProperties, ReactNode } from "react";
import type { ScriptMode } from "./shared";

// Étape « Audio / Musique » de Texte → Vidéo
export type SoundChoice = "none" | "site" | "ambiance" | "file";

export interface AudioSettings {
  sound: SoundChoice;
  track: string; // nom du fichier dans server/assets/music
  musicVolume: number;
  voiceVolume: number;
  file: File | null; // « Ma musique »
}

export const AUDIO_DEFAULTS: AudioSettings = { sound: "site", track: "", musicVolume: 20, voiceVolume: 100, file: null };

const SOUNDS: { id: SoundChoice; icon: string; label: string; hint: string }[] = [
  { id: "none", icon: "🔇", label: "Aucune musique", hint: "Voix uniquement." },
  { id: "site", icon: "🎵", label: "Musique Viral", hint: "La piste originale Viral, discrète sous la narration." },
  { id: "ambiance", icon: "🌧️", label: "Ambiance", hint: "Pluie, vent, espace…" },
  { id: "file", icon: "⬆️", label: "Ma musique", hint: "Importe ton propre fichier." },
];

interface MusicStepProps {
  script: string;
  mode: ScriptMode;
  voiceURI: string;
  rate: number;
  audio: AudioSettings;
  setAudio: (audio: AudioSettings) => void;
}

// Un seul son à la fois : on garde de quoi arrêter le test en cours
let stopCurrent: (() => void) | null = null;

function MusicStep({ script, mode, voiceURI, rate, audio, setAudio }: MusicStepProps) {
  const [library, setLibrary] = useState<string[]>([]);
  const [testing, setTesting] = useState("");
  const [error, setError] = useState("");
  const fileUrl = useRef<{ file: File; url: string } | null>(null);
  const set = <K extends keyof AudioSettings>(key: K, value: AudioSettings[K]) => setAudio({ ...audio, [key]: value });

  // Liste des musiques du site
  useEffect(() => {
    fetch("/api/story/music")
      .then((r) => r.json())
      .then((data) => setLibrary(Array.isArray(data.music) ? data.music : []))
      .catch(() => setLibrary([]));
    return () => stopCurrent?.();
  }, []);

  const tracks = library.filter((name) => (audio.sound === "ambiance") === name.startsWith("Ambiance"));
  const trackName = (name: string) => name.replace(/\.[^.]+$/, "").replace(/^(Ambiance|Viral) - /, "");

  // Choisit automatiquement la première piste de la catégorie
  useEffect(() => {
    if ((audio.sound === "site" || audio.sound === "ambiance") && tracks.length && !tracks.includes(audio.track)) {
      setAudio({ ...audio, track: tracks[0] });
    }
  }, [audio, tracks, setAudio]);

  // Adresse du fichier importé (créée une seule fois par fichier)
  if (audio.file && fileUrl.current?.file !== audio.file) {
    if (fileUrl.current) URL.revokeObjectURL(fileUrl.current.url);
    fileUrl.current = { file: audio.file, url: URL.createObjectURL(audio.file) };
  }

  const musicUrl =
    audio.sound === "file"
      ? audio.file && fileUrl.current ? fileUrl.current.url : ""
      : (audio.sound === "site" || audio.sound === "ambiance") && tracks.includes(audio.track)
        ? `/api/story/music/${encodeURIComponent(audio.track)}`
        : "";
  const hasVoice = mode !== "none" && script.trim().length > 0;
  const voice = voiceURI.startsWith("local:") ? voiceURI.slice(6) : "morphee";

  function pickFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) setAudio({ ...audio, file });
  }

  // Test de 12 secondes avec les mêmes volumes que la vidéo finale
  async function test(kind: "voice" | "music" | "both") {
    if (testing === kind) return stopCurrent?.();
    stopCurrent?.();
    setError("");
    setTesting(kind);
    const context = new AudioContext();
    const sources: AudioBufferSourceNode[] = [];
    let ended = false;
    const finish = () => {
      if (ended) return;
      ended = true;
      sources.forEach((s) => {
        try {
          s.stop();
        } catch {
          // déjà arrêté
        }
      });
      context.close().catch(() => {});
      stopCurrent = null;
      setTesting((t) => (t === kind ? "" : t));
    };
    stopCurrent = finish;
    try {
      const parts: { url: string; gain: number }[] = [];
      if (kind !== "music" && hasVoice) {
        const response = await fetch("/api/voice", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ voice, input: script.trim().slice(0, 300), speed: rate }),
        });
        if (!response.ok) throw new Error("Impossible de générer la voix. Le serveur est-il lancé ?");
        parts.push({ url: URL.createObjectURL(await response.blob()), gain: audio.voiceVolume / 100 });
      }
      if (kind !== "voice" && musicUrl) parts.push({ url: musicUrl, gain: audio.musicVolume / 100 });
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = -2;
      limiter.ratio.value = 20;
      limiter.connect(context.destination);
      for (const part of parts) {
        const buffer = await context.decodeAudioData(await (await fetch(part.url)).arrayBuffer());
        if (ended) return;
        const source = context.createBufferSource();
        source.buffer = buffer;
        const gain = context.createGain();
        gain.gain.value = part.gain;
        source.connect(gain).connect(limiter);
        sources.push(source);
      }
      sources.forEach((s) => s.start(0, 0, 12));
      window.setTimeout(finish, 12000);
    } catch (e) {
      finish();
      setError((e as Error).message || "Le test audio a échoué.");
    }
  }

  return (
    <section className="wizard-card">
      <header className="wizard-card-head">
        <span className="wizard-num">06</span>
        <div>
          <h2>Musique et ambiance</h2>
          <p>Choisis un fond audio discret. La narration reste prioritaire.</p>
        </div>
      </header>

      <div style={grid}>
        {SOUNDS.map((o) => {
          const selected = audio.sound === o.id;
          return (
            <button key={o.id} style={{ ...card, ...(selected ? cardOn : {}) }} aria-pressed={selected} onClick={() => set("sound", o.id)}>
              <span style={icon} aria-hidden="true">{o.icon}</span>
              <span style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <strong style={{ fontSize: 16 }}>{o.label}</strong>
                <small style={{ color: "#a5a8c0", fontSize: 12 }}>{o.hint}</small>
              </span>
            </button>
          );
        })}
      </div>

      {(audio.sound === "site" || audio.sound === "ambiance") && (
        <Panel>
          {tracks.length ? (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 12, flex: "1 1 260px" }}>
                <span style={{ ...icon, background: "linear-gradient(135deg, #7c5cf5, #5b7bf0)" }} aria-hidden="true">🎵</span>
                <div>
                  <strong>{trackName(audio.track)}</strong>
                  {tracks.length > 1 && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                      {tracks.map((t) => (
                        <button key={t} style={{ ...chip, ...(audio.track === t ? chipOn : {}) }} aria-pressed={audio.track === t} onClick={() => set("track", t)}>
                          {trackName(t)}
                        </button>
                      ))}
                    </div>
                  )}
                  <small style={{ display: "block", color: "#a5a8c0", fontSize: 12, marginTop: 4 }}>Piste utilisée dans la vidéo</small>
                </div>
              </div>
              {musicUrl && <audio controls src={musicUrl} style={{ flex: "1 1 280px", height: 40 }} />}
            </>
          ) : (
            <p style={note}>Aucun son dans cette catégorie. Ajoute des fichiers dans server/assets/music/.</p>
          )}
        </Panel>
      )}

      {audio.sound === "file" && (
        <Panel>
          <label style={upload}>
            <input type="file" accept=".mp3,.wav,.ogg,.m4a,audio/*" onChange={pickFile} style={{ display: "none" }} />
            {audio.file ? `🎵 ${audio.file.name} · changer` : "⬆️ Choisir un fichier MP3, WAV, OGG ou M4A"}
          </label>
          {musicUrl && <audio controls src={musicUrl} style={{ flex: "1 1 280px", height: 40 }} />}
          <p style={{ ...note, flexBasis: "100%" }}>Utilise uniquement une musique que tu as le droit de publier.</p>
        </Panel>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 14, marginTop: 14 }}>
        {audio.sound !== "none" && (
          <Slider label={`Volume du fond sonore · ${audio.musicVolume}%`} hint="La voix reste prioritaire. Réduis ce niveau si la musique couvre la narration." max={100} value={audio.musicVolume} onChange={(v) => set("musicVolume", v)} />
        )}
        {hasVoice && (
          <Slider label={`Volume voix · ${audio.voiceVolume}%`} hint="Ajuste uniquement le niveau de la narration dans le mix final." max={200} value={audio.voiceVolume} onChange={(v) => set("voiceVolume", v)} />
        )}
      </div>

      {(hasVoice || musicUrl) && (
        <Panel>
          <div style={{ flex: "1 1 260px" }}>
            <strong>🎧 Tester le mix audio</strong>
            <small style={{ display: "block", color: "#a5a8c0", fontSize: 13, marginTop: 4 }}>
              Écoute 12 secondes avec les mêmes volumes que la vidéo finale.
            </small>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {hasVoice && <button style={mixButton} onClick={() => test("voice")}>{testing === "voice" ? "■ Stop" : "▶ Voix seule"}</button>}
            {musicUrl && <button style={mixButton} onClick={() => test("music")}>{testing === "music" ? "■ Stop" : "▶ Fond sonore seul"}</button>}
            {hasVoice && musicUrl && (
              <button style={{ ...mixButton, ...mixMain }} onClick={() => test("both")}>{testing === "both" ? "■ Stop" : "▶ Voix + fond sonore"}</button>
            )}
          </div>
          {error && <p style={{ ...note, color: "#ff9a9a", flexBasis: "100%" }}>{error}</p>}
        </Panel>
      )}
    </section>
  );
}

function Panel({ children }: { children: ReactNode }) {
  return <div style={panel}>{children}</div>;
}

function Slider({ label, hint, max, value, onChange }: { label: string; hint: string; max: number; value: number; onChange: (v: number) => void }) {
  return (
    <div style={{ ...panel, marginTop: 0, flexDirection: "column", alignItems: "stretch", gap: 10 }}>
      <span style={{ color: "#e5e7f5" }}>{label}</span>
      <input type="range" min={0} max={max} step={5} value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ width: "100%" }} />
      <small style={{ color: "#a5a8c0", fontSize: 12 }}>{hint}</small>
    </div>
  );
}

const grid: CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 };
const card: CSSProperties = {
  display: "flex", alignItems: "center", gap: 12, padding: "18px 16px", textAlign: "left",
  background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 16,
  color: "#fff", cursor: "pointer", font: "inherit",
};
const cardOn: CSSProperties = {
  background: "linear-gradient(150deg, rgba(118,90,240,0.32), rgba(60,80,200,0.12))",
  borderColor: "rgba(160,135,255,0.95)", boxShadow: "0 0 0 1px rgba(160,135,255,0.35)",
};
const icon: CSSProperties = {
  display: "grid", width: 38, height: 38, flex: "none", placeItems: "center",
  background: "rgba(255,255,255,0.07)", borderRadius: 10, fontSize: 18,
};
const panel: CSSProperties = {
  display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 14,
  marginTop: 14, padding: "14px 16px", background: "rgba(10,12,26,0.55)",
  border: "1px solid rgba(139,108,247,0.3)", borderRadius: 14, color: "#fff",
};
const chip: CSSProperties = {
  padding: "5px 12px", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.12)",
  borderRadius: 999, color: "#d8dbf0", fontSize: 13, cursor: "pointer",
};
const chipOn: CSSProperties = { background: "rgba(118,90,240,0.3)", borderColor: "rgba(160,135,255,0.95)", color: "#fff" };
const upload: CSSProperties = {
  flex: "1 1 280px", padding: "12px 16px", background: "rgba(255,255,255,0.05)",
  border: "1px dashed rgba(255,255,255,0.25)", borderRadius: 12, cursor: "pointer",
};
const note: CSSProperties = { margin: 0, color: "#a5a8c0", fontSize: 13 };
const mixButton: CSSProperties = {
  padding: "12px 18px", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.12)",
  font: "inherit", borderRadius: 12, color: "#fff", fontWeight: 700, cursor: "pointer",
};
const mixMain: CSSProperties = { background: "linear-gradient(135deg, #7c5cf5, #5b7bf0)", border: "none" };

export default MusicStep;