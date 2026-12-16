import os
home = os.path.expanduser("~/viral/")
files = {
    "index": home + "server/index.js",
    "local": home + "server/localTts.js",
    "story": home + "server/story.js",
    "voix": home + "src/components/steps/VoiceStep.tsx",
}
changes = {
    "index": [
        ('''import { handleTts } from "./tts.js";''', '''import { handleTts } from "./tts.js";
import { handleElevenVoices } from "./elevenlabs.js";'''),
        ('''      if (route === "POST /api/voice") {''', '''      if (route === "GET /api/eleven/voices") {
        if (!currentUser(req)) return send(res, 401, { error: "Connecte-toi pour utiliser les voix." });
        return await handleElevenVoices(req, res);
      }

      if (route === "POST /api/voice") {'''),
    ],
    "local": [
        ('''import { fileURLToPath } from "node:url";''', '''import { fileURLToPath } from "node:url";
import { elevenSpeak, isElevenVoice } from "./elevenlabs.js";'''),
        # Vidéo : une voix ElevenLabs passe par l'API d'ElevenLabs
        ('''export async function synthesizeVoice(text, voiceId, speed, target) {
''', '''export async function synthesizeVoice(text, voiceId, speed, target) {
  if (isElevenVoice(voiceId)) {
    fs.copyFileSync(await elevenSpeak(text, voiceId, speed), target);
    return;
  }
'''),
        # Écoute dans la page (étape Voix, aperçu du Montage)
        ('''  if (!voice) return json(res, 400, { error: "Voix inconnue." });''', '''  if (isElevenVoice(voiceId)) {
    try {
      return sendAudio(res, await elevenSpeak(text, voiceId, speed), "eleven");
    } catch (error) {
      return json(res, 502, { error: error instanceof Error ? error.message : "ElevenLabs ne répond pas." });
    }
  }
  if (!voice) return json(res, 400, { error: "Voix inconnue." });'''),
    ],
    "story": [
        ('''import { synthesizeVoice, VOICES } from "./localTts.js";''', '''import { synthesizeVoice, VOICES } from "./localTts.js";
import { isElevenVoice } from "./elevenlabs.js";'''),
        ('''    voice: input.voice && Object.hasOwn(VOICES, input.voice) ? input.voice : null,''',
         '''    voice: input.voice && (Object.hasOwn(VOICES, input.voice) || isElevenVoice(input.voice)) ? input.voice : null,'''),
        ('''    await synthesizeVoice(sentence.replace(MARKS, ""), settings.voice, settings.speed, mp3);''',
         '''    await synthesizeVoice(sentence.replace(MARKS, ""), settings.voice, settings.speed, mp3).catch((error) => {
      // Message clair pour ElevenLabs (clé refusée, crédits épuisés…)
      if (isElevenVoice(settings.voice)) throw new UserError(error instanceof Error ? error.message : "ElevenLabs ne répond pas.");
      throw error;
    });'''),
    ],
    "voix": [
        ('''  const [error, setError] = useState("");
''', '''  const [error, setError] = useState("");
  const [eleven, setEleven] = useState<{ id: string; name: string; category: string; labels: string[]; preview: string }[]>([]);
  const [elevenState, setElevenState] = useState<"loading" | "off" | "on" | "error">("loading");
  const [elevenError, setElevenError] = useState("");
'''),
        # La voix choisie peut être une voix ElevenLabs (« el:… ») : on ne la remplace pas par la voix par défaut
        ('''    if (!VOICES.some((voice) => voice.id === selected)) {''', '''    if (!VOICES.some((voice) => voice.id === selected) && !selected.startsWith("el:")) {'''),
        ('''  // Nettoyage en quittant l'étape''', '''  // Mes voix ElevenLabs (la clé reste sur le serveur)
  useEffect(() => {
    let cancelled = false;
    fetch("/api/eleven/voices")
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
  }, []);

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

  // Nettoyage en quittant l'étape'''),
        ('''        })}
      </div>

      {error && <p className="message error-message">{error}</p>}''', '''        })}
      </div>

      <h3 className="voice-subtitle">Mes voix ElevenLabs ✨</h3>
      {elevenState === "loading" && <p className="step-info">Chargement de tes voix ElevenLabs…</p>}
      {elevenState === "off" && (
        <p className="step-info">Ajoute ta clé dans le fichier .env (ELEVENLABS_API_KEY) puis relance le serveur pour voir tes voix ElevenLabs ici.</p>
      )}
      {elevenState === "error" && <p className="message error-message">{elevenError || "ElevenLabs ne répond pas."}</p>}
      {elevenState === "on" && (
        <div className="voice-gallery">
          {eleven.map((voice) => {
            const key = "el:" + voice.id;
            const isSelected = key === selected;
            const isPlaying = playingId === key;
            return (
              <article key={key} className={isSelected ? "voice-card selected" : "voice-card"}>
                <span style={{ display: "grid", width: 64, height: 64, margin: "0 auto", placeItems: "center", borderRadius: "50%", fontSize: 26, fontWeight: 800, color: "#fff", background: "linear-gradient(135deg, #7c5cf5, #35d6b0)", boxShadow: isPlaying ? "0 0 0 4px rgba(53,214,176,0.5)" : "none" }}>
                  {voice.name.slice(0, 1).toUpperCase()}
                </span>
                <div className="voice-card-top">
                  <strong>{voice.name}</strong>
                  {isSelected && <span className="voice-check">✓ Choisie</span>}
                </div>
                <small style={{ color: "#9fa3ba", fontSize: 12, textAlign: "center" }}>
                  {[voice.category === "cloned" ? "Ma voix clonée" : "", ...voice.labels].filter(Boolean).join(" · ") || "ElevenLabs"}
                </small>
                <button
                  className="voice-play"
                  disabled={!voice.preview}
                  onClick={() => (isPlaying ? stopAudio() : playPreview(key, voice.preview))}
                >
                  {isPlaying ? "■ Stop" : voice.preview ? "▶ Écouter" : "Pas d'extrait"}
                </button>
                <button className="voice-pick" disabled={isSelected} onClick={() => setVoiceURI(VOICE_PREFIX + key)}>
                  {isSelected ? "Voix choisie" : "Choisir"}
                </button>
              </article>
            );
          })}
        </div>
      )}

      {error && <p className="message error-message">{error}</p>}'''),
        ('''`▶ Écouter mon script avec la voix ${voiceLabel(selected)}`''',
         '''`▶ Écouter mon script avec la voix ${selected.startsWith("el:") ? (eleven.find((v) => "el:" + v.id === selected)?.name ?? "ElevenLabs") : voiceLabel(selected)}`'''),
    ],
}
texts = {k: open(v, encoding="utf-8").read() for k, v in files.items()}
if "handleElevenVoices" in texts["index"] and "playPreview" in texts["voix"]:
    print("Déjà installé, rien à faire.")
elif not os.path.exists(home + "server/elevenlabs.js"):
    print("ERREUR : crée d'abord server/elevenlabs.js.")
else:
    missing = [f"{k} {i + 1}" for k, lst in changes.items() for i, (o, _) in enumerate(lst) if texts[k].count(o) != 1]
    if missing:
        print("ERREUR : code attendu introuvable :", ", ".join(missing), ". Rien n'a été modifié.")
    else:
        for k, lst in changes.items():
            for o, n in lst:
                texts[k] = texts[k].replace(o, n)
            open(files[k], "w", encoding="utf-8").write(texts[k])
        print("OK : voix ElevenLabs installées (serveur + étape Voix).")