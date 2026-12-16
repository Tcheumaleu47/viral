import { useEffect, useRef, useState } from "react";
import "./voiceCloner.css";

interface VoiceClonerProps {
  onCloned: (id: string) => void; // la nouvelle voix est prête : on recharge la galerie et on la choisit
}

// Texte à lire au micro (environ 1 minute, avec des sons variés)
const READING =
  "Bonjour ! Aujourd'hui, je te raconte une histoire incroyable. Tu vas voir, c'est plus surprenant que tu ne le penses. " +
  "Imagine une petite ville au bord de la mer, avec ses maisons colorées et son vieux phare. Chaque matin, les pêcheurs partent avant le lever du soleil. " +
  "Mais un jour, quelque chose d'étrange arrive : le phare s'allume tout seul, en plein midi. Personne ne comprend pourquoi. " +
  "Alors, est-ce un simple bug électrique, ou bien un message caché ? Reste jusqu'à la fin, parce que la réponse va te surprendre. " +
  "Et si cette vidéo t'a plu, abonne-toi et dis-moi en commentaire ce que tu en penses !";

const LANGS: [string, string][] = [
  ["fr", "🇫🇷 Français"],
  ["en", "🇬🇧 Anglais"],
  ["es", "🇪🇸 Espagnol"],
  ["de", "🇩🇪 Allemand"],
  ["it", "🇮🇹 Italien"],
  ["pt", "🇵🇹 Portugais"],
  ["ar", "🇸🇦 Arabe"],
];

const MIN_SECONDS = 30;
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function VoiceCloner({ onCloned }: VoiceClonerProps) {
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState<"mic" | "file">("mic");
  const [name, setName] = useState("");
  const [language, setLanguage] = useState("fr");
  const [gender, setGender] = useState("");
  const [denoise, setDenoise] = useState(true);
  const [consent, setConsent] = useState(false);

  const [audio, setAudio] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState("");
  const [duration, setDuration] = useState(0);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(0);

  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const startRef = useRef(0);

  function setSample(blob: Blob | null) {
    setAudioUrl((old) => {
      if (old) URL.revokeObjectURL(old);
      return blob ? URL.createObjectURL(blob) : "";
    });
    setAudio(blob);
    setDuration(0);
    setDone("");
  }

  function stopTracks() {
    if (timerRef.current) window.clearInterval(timerRef.current);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    ctxRef.current?.close().catch(() => {});
    streamRef.current = null;
    ctxRef.current = null;
    setLevel(0);
  }

  // Nettoyage si on quitte l'étape pendant un enregistrement
  useEffect(() => () => stopTracks(), []);

  async function startRecording() {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;

      // Petit vu-mètre pour voir que le micro capte bien
      const ctx = new AudioContext();
      ctxRef.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
        setLevel(Math.min(1, peak / 64));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();

      const chunks: Blob[] = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
      recorder.onstop = () => {
        stopTracks();
        setSample(new Blob(chunks, { type: recorder.mimeType || "audio/webm" }));
        setDuration((Date.now() - startRef.current) / 1000); // le navigateur ne donne pas toujours la durée d'un enregistrement
      };
      recorderRef.current = recorder;
      recorder.start(250);

      setSample(null);
      setElapsed(0);
      setRecording(true);
      startRef.current = Date.now();
      timerRef.current = window.setInterval(() => setElapsed((Date.now() - startRef.current) / 1000), 200);
    } catch {
      setError("Impossible d'utiliser le micro. Autorise-le dans ton navigateur (icône à gauche de l'adresse), puis réessaie.");
    }
  }

  function stopRecording() {
    setRecording(false);
    recorderRef.current?.stop();
  }

  function importFile(file: File | undefined) {
    if (!file) return;
    setError("");
    if (file.size > 25 * 1024 * 1024) {
      setError("Fichier trop lourd : 25 Mo maximum.");
      return;
    }
    setSample(file);
  }

  const seconds = duration || elapsed;
  const tooShort = Boolean(audio) && duration > 0 && duration < MIN_SECONDS;
  const missing = !name.trim()
    ? "Donne un nom à ta voix."
    : !audio
      ? source === "mic"
        ? "Enregistre ta voix (au moins 30 secondes)."
        : "Importe un fichier audio."
      : tooShort
        ? `Ton audio est trop court (${Math.round(duration)} s) : il faut au moins 30 secondes.`
        : !consent
          ? "Coche la case de consentement."
          : "";

  async function send() {
    if (!audio || missing) return;
    setSending(true);
    setError("");
    try {
      const query = new URLSearchParams({ name: name.trim(), language, gender, denoise: denoise ? "1" : "0" });
      const response = await fetch(`/api/eleven/clone?${query}`, {
        method: "POST",
        headers: { "Content-Type": audio.type || "application/octet-stream" },
        body: audio,
      });
      const data: { id?: string; error?: string } = await response.json().catch(() => ({}));
      if (!response.ok || !data.id) {
        setError(data.error || "Le clonage a échoué.");
        return;
      }
      setDone(`✅ « ${name.trim()} » est prête ! Elle est choisie pour ta vidéo et rangée dans tes voix.`);
      setName("");
      setConsent(false);
      setSample(null);
      onCloned(data.id);
    } catch {
      setError("Le serveur ne répond pas. Lance « npm run server » dans un second terminal.");
    } finally {
      setSending(false);
    }
  }

  if (!open) {
    return (
      <button type="button" className="vc-open" onClick={() => setOpen(true)}>
        <span className="vc-open-icon">🎙️</span>
        <span>
          <strong>Cloner une voix</strong>
          <small>Enregistre 1 minute de ta voix : elle lira tes scripts.</small>
        </span>
        <span className="vc-open-plus">＋</span>
      </button>
    );
  }

  return (
    <div className="vc">
      <div className="vc-head">
        <h4>🎙️ Cloner une voix</h4>
        <button type="button" className="vc-close" onClick={() => setOpen(false)} disabled={recording || sending}>
          ✕
        </button>
      </div>

      <div className="vc-fields">
        <label>
          Nom de la voix
          <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Ex : Ma voix" />
        </label>
        <label>
          Langue
          <select value={language} onChange={(e) => setLanguage(e.target.value)}>
            {LANGS.map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Genre
          <select value={gender} onChange={(e) => setGender(e.target.value)}>
            <option value="">Non précisé</option>
            <option value="female">Femme</option>
            <option value="male">Homme</option>
          </select>
        </label>
      </div>

      <div className="vc-tabs">
        <button type="button" className={source === "mic" ? "on" : ""} onClick={() => setSource("mic")} disabled={recording}>
          🎤 Enregistrer au micro
        </button>
        <button type="button" className={source === "file" ? "on" : ""} onClick={() => setSource("file")} disabled={recording}>
          📁 Importer un fichier
        </button>
      </div>

      {source === "mic" && (
        <div className="vc-mic">
          <p className="vc-hint">Lis ce texte à voix haute, naturellement, dans un endroit calme :</p>
          <blockquote className="vc-reading">{READING}</blockquote>

          <div className="vc-rec-row">
            {!recording ? (
              <button type="button" className="vc-rec" onClick={startRecording}>
                ● {audio ? "Recommencer" : "Commencer l'enregistrement"}
              </button>
            ) : (
              <button type="button" className="vc-rec stop" onClick={stopRecording}>
                ■ Arrêter
              </button>
            )}
            <span className={recording ? "vc-time live" : "vc-time"}>{fmt(seconds)}</span>
            <div className="vc-meter" aria-hidden>
              <i style={{ width: `${Math.round(level * 100)}%` }} />
            </div>
          </div>
          {recording && (
            <div className="vc-progress">
              <i style={{ width: `${Math.min(100, (elapsed / 60) * 100)}%` }} className={elapsed >= MIN_SECONDS ? "ok" : ""} />
              <span>{elapsed < MIN_SECONDS ? `Encore ${Math.ceil(MIN_SECONDS - elapsed)} s minimum` : "C'est bon ! Idéal : jusqu'à 1 minute ou plus."}</span>
            </div>
          )}
        </div>
      )}

      {source === "file" && (
        <label className="vc-drop">
          <input type="file" accept="audio/*,video/*" onChange={(e) => importFile(e.target.files?.[0])} />
          <span>📂 Choisis un fichier (MP3, WAV, M4A ou vidéo) : au moins 30 secondes, une seule personne qui parle, sans musique.</span>
        </label>
      )}

      {audioUrl && !recording && (
        <div className="vc-sample">
          <span>Ton échantillon :</span>
          <audio
            controls
            src={audioUrl}
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              if (source === "file" && Number.isFinite(d)) setDuration(d);
            }}
          />
        </div>
      )}

      <label className="vc-check">
        <input type="checkbox" checked={denoise} onChange={(e) => setDenoise(e.target.checked)} />
        Enlever le bruit de fond
      </label>
      <label className="vc-check consent">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        C'est ma propre voix, ou la personne m'a donné son accord pour la cloner.
      </label>

      {error && <p className="message error-message">{error}</p>}
      {done && <p className="vc-done">{done}</p>}
      {missing && !done && <p className="vc-missing">🟠 {missing}</p>}

      <button type="button" className="vc-send" disabled={Boolean(missing) || sending || recording} onClick={send}>
        {sending ? "Clonage en cours… (10 à 30 secondes)" : "✨ Créer ma voix"}
      </button>
      <p className="vc-note">
        Ta voix clonée apparaîtra dans « Mes voix ElevenLabs ». Quand elle lit un script, elle utilise tes crédits comme les autres voix (1 caractère = 1 crédit).
      </p>
    </div>
  );
}

export default VoiceCloner;