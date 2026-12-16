import { useCallback, useEffect, useRef, useState } from "react";
import type { ScriptMode } from "./shared";
import { DEFAULT_VOICE, SAMPLE_TEXT, VOICES, VOICE_PREFIX, voiceLabel } from "./voices";
import "./voices.css";
import VoiceAvatar from "./VoiceAvatar";
import ElevenGallery, { type ElevenVoice } from "./ElevenGallery";
import VoiceCloner from "./VoiceCloner";

interface VoiceStepProps {
  active: boolean;
  script: string;
  mode: ScriptMode;
  voiceURI: string;
  setVoiceURI: (value: string) => void;
  voiceStyle?: string;
  setVoiceStyle?: (value: string) => void;
  rate: number;
  setRate: (value: number) => void;
}

function VoiceStep({ active, script, mode, voiceURI, setVoiceURI, rate, setRate }: VoiceStepProps) {
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [eleven, setEleven] = useState<ElevenVoice[]>([]);
  const [elevenState, setElevenState] = useState<"loading" | "off" | "on" | "error">("loading");
  const [elevenError, setElevenError] = useState("");
  const [reload, setReload] = useState(0); // +1 = relire la liste des voix

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlsRef = useRef<Map<string, string>>(new Map());
  const requestRef = useRef(0); // numéro de la dernière demande de lecture

  const selected = voiceURI.startsWith(VOICE_PREFIX) ? voiceURI.slice(VOICE_PREFIX.length) : "";
  const hasScript = mode !== "none" && script.trim().length > 0;
  const pickEleven = useCallback((key: string) => setVoiceURI(VOICE_PREFIX + key), [setVoiceURI]);

  // Voix par défaut
  useEffect(() => {
    if (!VOICES.some((voice) => voice.id === selected) && !selected.startsWith("el:")) {
      setVoiceURI(VOICE_PREFIX + DEFAULT_VOICE);
    }
  }, [selected, setVoiceURI]);

  // Mes voix ElevenLabs (la clé reste sur le serveur)
  useEffect(() => {
    let cancelled = false;
    fetch("/api/eleven/voices", { cache: "no-store" })
      .then((r) => r.json())
      .then((data: { enabled?: boolean; voices?: typeof eleven; error?: string }) => {
        if (cancelled) return;
        if (!data.enabled) return setElevenState("off");
        setEleven(Array.isArray(data.voices) ? data.voices : []);
        setElevenError(data.error ?? "");
        setElevenState(data.error ? "error" : "on");
      })
      .catch(() => !cancelled && setElevenState("error"));
    return () => {
      cancelled = true;
    };
  }, [reload]);

  // Écoute de l'extrait gratuit fourni par ElevenLabs (ne consomme pas de crédits)
  function playPreview(id: string, url: string) {
    stopAudio();
    const audio = new Audio(url);
    audio.onended = () => setPlayingId(null);
    audioRef.current = audio;
    setPlayingId(id);
    audio.play().catch(() => {
      setPlayingId(null);
      setError("Impossible de lire l'extrait de cette voix.");
    });
  }

  // Nettoyage en quittant l'étape
  useEffect(() => {
    const urls = urlsRef.current;
    return () => {
      requestRef.current += 1; // ignore les réponses qui arrivent trop tard
      audioRef.current?.pause();
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  function stopAudio() {
    requestRef.current += 1; // annule aussi une lecture en préparation
    audioRef.current?.pause();
    audioRef.current = null;
    setPlayingId(null);
    setLoadingId(null);
  }

  // Couper le son quand on quitte le Studio
  useEffect(() => {
    if (!active) stopAudio();
  }, [active]);

  async function play(id: string, voice: string, text: string) {
    stopAudio();
    const request = requestRef.current;
    const isOutdated = () => request !== requestRef.current;
    setError("");
    setLoadingId(id);

    try {
      const cacheKey = JSON.stringify([voice, rate, text]);
      let url = urlsRef.current.get(cacheKey);

      if (!url) {
        const response = await fetch("/api/voice", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ voice, input: text, speed: rate }),
        });

        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          if (isOutdated()) return;
          setError(data.error || "Impossible de générer la voix.");
          return;
        }

        const blob = await response.blob();
        if (isOutdated()) return;
        url = URL.createObjectURL(blob);
        urlsRef.current.set(cacheKey, url);
      }

      if (isOutdated()) return;
      const audio = new Audio(url);
      audio.onended = () => setPlayingId(null);
      audioRef.current = audio;
      setPlayingId(id);
      await audio.play().catch(() => {
        if (isOutdated()) return;
        setPlayingId(null);
        setError("La lecture a été bloquée ou a échoué. Clique de nouveau sur Écouter.");
      });
    } catch {
      if (isOutdated()) return;
      setPlayingId(null);
      setError("Le serveur ne répond pas. Lance « npm run server » dans un second terminal.");
    } finally {
      if (!isOutdated()) setLoadingId(null);
    }
  }

  return (
    <section className="wizard-card">
      <header className="wizard-card-head">
        <span className="wizard-num">04</span>
        <div>
          <h2>Voix</h2>
          <p>Écoute tes voix, mets tes préférées en favori ⭐, puis choisis celle de ta vidéo.</p>
        </div>
      </header>

      {mode === "none" && (
        <p className="step-info">
          Tu as choisi « Sans texte » : cette étape est facultative, mais tu peux quand même
          écouter les voix.
        </p>
      )}

      <label htmlFor="rate">Vitesse : {rate.toFixed(1)}x</label>
      <input
        id="rate"
        type="range"
        min="0.5"
        max="2"
        step="0.1"
        value={rate}
        onChange={(e) => setRate(Number(e.target.value))}
      />

      {elevenState !== "on" && (
      <>
      <h3 className="voice-subtitle">Galerie des voix</h3>
      <div className="voice-gallery">
        {VOICES.map((voice) => {
          const isSelected = voice.id === selected;
          const isLoading = loadingId === voice.id;
          const isPlaying = playingId === voice.id;

          return (
            <article
              key={voice.id}
              className={isSelected ? "voice-card selected" : "voice-card"}
            >
              <VoiceAvatar voice={voice.id} playing={isPlaying} loading={isLoading} />

              <div className="voice-card-top">
                <strong>{voice.name}</strong>
                {isSelected && <span className="voice-check">✓ Choisie</span>}
              </div>

              <small style={{ color: "#9fa3ba", fontSize: 12, textAlign: "center" }}>
                {voice.hint}
              </small>

              <button
                className="voice-play"
                disabled={isLoading}
                onClick={() => (isPlaying ? stopAudio() : play(voice.id, voice.id, SAMPLE_TEXT))}
              >
                {isLoading ? "Génération…" : isPlaying ? "■ Stop" : "▶ Écouter"}
              </button>

              <button
                className="voice-pick"
                disabled={isSelected}
                onClick={() => setVoiceURI(VOICE_PREFIX + voice.id)}
              >
                {isSelected ? "Voix choisie" : "Choisir"}
              </button>
            </article>
          );
        })}
      </div>
      </>
      )}

      <h3 className="voice-subtitle">Mes voix ElevenLabs ✨</h3>
      {elevenState === "loading" && <p className="step-info">Chargement de tes voix ElevenLabs…</p>}
      {elevenState === "off" && (
        <p className="step-info">Ajoute ta clé dans le fichier .env (ELEVENLABS_API_KEY) puis relance le serveur pour voir tes voix ElevenLabs ici.</p>
      )}
      {elevenState === "error" && <p className="message error-message">{elevenError || "ElevenLabs ne répond pas."}</p>}
      {elevenState === "on" && (
        <VoiceCloner
          onCloned={(id) => {
            setReload((n) => n + 1);
            pickEleven("el:" + id);
          }}
        />
      )}

      {elevenState === "on" && (
        <ElevenGallery
          voices={eleven}
          selected={selected}
          playingId={playingId}
          onPlay={playPreview}
          onStop={stopAudio}
          onPick={pickEleven}
        />
      )}

      {error && <p className="message error-message">{error}</p>}

      {hasScript && selected && (
        <button
          className="step-action"
          disabled={loadingId === "script"}
          onClick={() =>
            playingId === "script" ? stopAudio() : play("script", selected, script.trim())
          }
        >
          {loadingId === "script"
            ? "Génération de ta narration…"
            : playingId === "script"
              ? "■ Arrêter"
              : `▶ Écouter mon script avec la voix ${selected.startsWith("el:") ? (eleven.find((v) => "el:" + v.id === selected)?.name ?? "ElevenLabs") : voiceLabel(selected)}`}
        </button>
      )}

      <p className="step-hint">
        ▶ Écouter sur une carte est gratuit (extrait d'ElevenLabs). « Écouter mon script » et la vidéo
        utilisent tes crédits ElevenLabs (1 caractère = 1 crédit) ; le même texte n'est jamais payé deux fois.
      </p>
    </section>
  );
}

export default VoiceStep;
