import { useEffect, useMemo, useRef, useState } from "react";
import type { Format, Platform, Project, ProjectDraft, TimelineItem } from "../types";
import TimelineEditor from "./TimelineEditor";

interface StudioProps {
  active: boolean;
  projectToLoad: Project | null;
  onLoaded: () => void;
  onSave: (draft: ProjectDraft) => void;
  format?: Format;
}

const PLATFORMS: { value: Platform; label: string; maxSeconds: number }[] = [
  { value: "TikTok", label: "TikTok", maxSeconds: 60 },
  { value: "Instagram", label: "Instagram Reels", maxSeconds: 90 },
  { value: "YouTube", label: "YouTube Shorts", maxSeconds: 60 },
];

const WORDS_PER_MINUTE = 150;

function formatDuration(seconds: number) {
  const s = Math.round(seconds);
  const m = Math.floor(s / 60);
  return m > 0 ? `${m} min ${String(s % 60).padStart(2, "0")} s` : `${s} s`;
}

function Studio({ active, projectToLoad, onLoaded, onSave, format = "9:16" }: StudioProps) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceURI, setVoiceURI] = useState("");
  const [rate, setRate] = useState(1);
  const [speaking, setSpeaking] = useState(false);

  const [projectId, setProjectId] = useState<string | undefined>();
  const [title, setTitle] = useState("");
  const [script, setScript] = useState("");
  const [platform, setPlatform] = useState<Platform>("TikTok");

  const [media, setMedia] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<string | null>(null);

  const [timeline, setTimeline] = useState<TimelineItem[]>([]);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [idea, setIdea] = useState("");
  const [tone, setTone] = useState("Dynamique");
  const [seconds, setSeconds] = useState(45);
  const [generating, setGenerating] = useState(false);
  const [aiError, setAiError] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRef = useRef<string | null>(null);

  const wordCount = script.trim() ? script.trim().split(/\s+/).length : 0;
  const platformInfo = PLATFORMS.find((p) => p.value === platform)!;
  const duration = (wordCount / WORDS_PER_MINUTE) * 60 / rate;
  const tooLong = duration > platformInfo.maxSeconds;

  // Voix françaises en premier
  const visibleVoices = useMemo(() => {
    const fr = voices.filter((v) => v.lang.toLowerCase().startsWith("fr"));
    return fr.length > 0 ? fr : voices;
  }, [voices]);

  // Charger les voix disponibles
  useEffect(() => {
    function loadVoices() {
      setVoices(window.speechSynthesis.getVoices());
    }
    loadVoices();
    window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", loadVoices);
      window.speechSynthesis.cancel();
    };
  }, []);

  // Choisir une voix par défaut
  useEffect(() => {
    if (visibleVoices.length > 0 && !visibleVoices.some((v) => v.voiceURI === voiceURI)) {
      setVoiceURI(visibleVoices[0].voiceURI);
    }
  }, [visibleVoices, voiceURI]);

  // Garder une référence du média
  useEffect(() => {
    mediaRef.current = media;
  }, [media]);

  // Libérer l'URL du média au démontage
  useEffect(() => {
    return () => {
      if (mediaRef.current) URL.revokeObjectURL(mediaRef.current);
    };
  }, []);

  // Couper la voix quand on quitte le Studio
  useEffect(() => {
    if (!active) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
    }
  }, [active]);

  // Ouvrir un projet
  useEffect(() => {
    if (!projectToLoad) return;

    setProjectId(projectToLoad.id);
    setTitle(projectToLoad.title);
    setScript(projectToLoad.script);
    setPlatform(projectToLoad.platform);
    setRate(projectToLoad.rate);
    if (projectToLoad.voiceURI) setVoiceURI(projectToLoad.voiceURI);

    setTimeline(projectToLoad.timeline ?? []);
    setError("");
    setSuccess("");

    onLoaded();
  }, [projectToLoad, onLoaded]);

  // Ajouter un élément dans la timeline
  function handleAddTimelineItem(
    type: TimelineItem["type"],
    name: string,
    itemDuration = 5
  ) {
    const lastEnd = timeline
      .filter((item) => item.type === type)
      .reduce((max, item) => Math.max(max, item.start + item.duration), 0);

    const newItem: TimelineItem = {
      id: crypto.randomUUID(),
      name,
      type,
      start: lastEnd,
      duration: itemDuration,
    };

    setTimeline((previous) => [...previous, newItem]);
  }

 // Ajouter des éléments dans la timeline
  function handleTimelineAdd(
    type: TimelineItem["type"],
    name: string,
    itemDuration = 5
  ) {
    // Générer les sous-titres à partir du script
    if (type === "text") {
      if (!script.trim()) {
        setError("Écris d'abord ton texte.");
        return;
      }
  
      setError("");
  
      // Découper le script en phrases
      const sentences = script
        .trim()
        .split(/(?<=[.!?])\s+|\n+/)
        .map((sentence) => sentence.trim())
        .filter(Boolean);
  
      // Trouver la fin du dernier sous-titre
      let start = timeline
        .filter((item) => item.type === "text")
        .reduce(
          (max, item) => Math.max(max, item.start + item.duration),
          0
        );
  
      // Calculer la durée de chaque phrase
      const newItems: TimelineItem[] = sentences.map((sentence) => {
        const words = sentence.split(/\s+/).length;
        const itemDuration = Math.max(
          1,
          Math.round((words * 60 / WORDS_PER_MINUTE / rate) * 10) / 10
        );
  
        const newItem: TimelineItem = {
          id: crypto.randomUUID(),
          name: sentence,
          type: "text",
          start,
          duration: itemDuration,
        };
  
        start += itemDuration;
  
        return newItem;
      });
  
      setTimeline((previous) => [...previous, ...newItems]);
      return;
    }
  
    // Ajouter la narration
    if (type === "audio") {
      handleAddTimelineItem(type, name, Math.max(5, Math.round(duration)));
      return;
    }
  
    // Ajouter les autres éléments
    handleAddTimelineItem(type, name, itemDuration);
  }

  // Supprimer un élément
  function handleRemoveTimelineItem(id: string) {
    setTimeline((previous) => previous.filter((item) => item.id !== id));
  }

  // Déplacer un élément (glisser-déposer)
  function handleMoveTimelineItem(
    id: string,
    start: number,
    type: TimelineItem["type"]
  ) {
    setTimeline((previous) =>
      previous.map((item) => (item.id === id ? { ...item, start, type } : item))
    );
  }

  function handleResizeTimelineItem(id: string, duration: number) { setTimeline((previous) => previous.map((item) => (item.id === id ? { ...item, duration } : item))); }

  // Générer un script avec l'IA
  async function handleGenerate() {
    if (!idea.trim()) {
      setAiError("Décris d'abord ton idée de vidéo.");
      return;
    }

    if (script.trim() && !window.confirm("Remplacer le script actuel par le script généré ?")) {
      return;
    }

    setAiError("");
    setGenerating(true);

    try {
      const response = await fetch("/api/generate-script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idea, platform, tone, seconds }),
      });

      const data = await response.json();

      if (!response.ok) {
        setAiError(data.error || "La génération a échoué.");
        return;
      }

      setScript(data.script);
      setSuccess("");
    } catch {
      setAiError("Le serveur IA ne répond pas. Lance « npm run server » dans un second terminal.");
    } finally {
      setGenerating(false);
    }
  }

  // Lire le script
  function handleSpeak() {
    if (!script.trim()) {
      setError("Écris d'abord ton script.");
      return;
    }

    setError("");
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(script);
    const voice = voices.find((v) => v.voiceURI === voiceURI);

    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    } else {
      utterance.lang = "fr-FR";
    }

    utterance.rate = rate;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);

    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  }

  // Arrêter la narration
  function handleStop() {
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }

  // Importer un média
  function handleMediaChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (media) URL.revokeObjectURL(media);

    setMedia(URL.createObjectURL(file));
    setMediaType(file.type);

    const type: TimelineItem["type"] = file.type.startsWith("video/") ? "video" : "image";
    handleAddTimelineItem(type, file.name, 5);
  }

  // Supprimer le média de l'aperçu
  function handleRemoveMedia() {
    if (media) URL.revokeObjectURL(media);

    setMedia(null);
    setMediaType(null);

    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  // Sauvegarder le projet
  function handleSave() {
    if (!script.trim()) {
      setSuccess("");
      setError("Écris d'abord ton script avant de sauvegarder.");
      return;
    }

    setError("");

    const finalTitle = title.trim() || `Projet ${new Date().toLocaleDateString("fr-FR")}`;

    onSave({ id: projectId, title: finalTitle, script, platform, voiceURI, rate, timeline });

    setTitle(finalTitle);
    setSuccess("Projet sauvegardé dans « Mes projets ».");
  }

  // Créer un nouveau projet
  function handleNew() {
    handleStop();
    handleRemoveMedia();

    setProjectId(undefined);
    setTitle("");
    setScript("");
    setTimeline([]);
    setError("");
    setSuccess("");
    setAiError("");
  }

  return (
    <div className="studio">
      <div className="studio-intro">
        <div>
          <h2>Ton espace de création 🎬</h2>
          <p>
            {projectId ? "Tu modifies un projet existant." : "Prépare ton prochain contenu vidéo."}
          </p>
        </div>

        <button className="ghost-button" onClick={handleNew}>
          + Nouveau projet
        </button>
      </div>

      <div className="studio-layout">
        <section className="editor-panel">
          <h3>1. Prépare ton script</h3>

          <label htmlFor="title">Titre du projet</label>
          <input
            id="title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex : 3 astuces pour gagner du temps"
          />

          <label htmlFor="platform">Plateforme</label>
          <select
            id="platform"
            value={platform}
            onChange={(e) => setPlatform(e.target.value as Platform)}
          >
            {PLATFORMS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>

          <div className="ai-box">
            <h4>✨ Générer avec l'IA</h4>

            <label htmlFor="idea">Ton idée de vidéo</label>
            <input
              id="idea"
              type="text"
              value={idea}
              onChange={(e) => { setIdea(e.target.value); setAiError(""); }}
              placeholder="Ex : 3 erreurs à éviter quand on débute le sport"
              maxLength={500}
            />

            <div className="ai-row">
              <div>
                <label htmlFor="tone">Ton</label>
                <select id="tone" value={tone} onChange={(e) => setTone(e.target.value)}>
                  <option>Dynamique</option>
                  <option>Drôle</option>
                  <option>Sérieux</option>
                  <option>Inspirant</option>
                </select>
              </div>

              <div>
                <label htmlFor="seconds">Durée</label>
                <select
                  id="seconds"
                  value={seconds}
                  onChange={(e) => setSeconds(Number(e.target.value))}
                >
                  <option value={20}>20 secondes</option>
                  <option value={30}>30 secondes</option>
                  <option value={45}>45 secondes</option>
                  <option value={60}>60 secondes</option>
                </select>
              </div>
            </div>

            {aiError && <p className="message error-message">{aiError}</p>}

            <button className="ai-button" onClick={handleGenerate} disabled={generating}>
              {generating ? "Génération en cours…" : "Générer le script"}
            </button>
          </div>

          <label htmlFor="script">Ton texte</label>
          <textarea
            id="script"
            value={script}
            onChange={(e) => setScript(e.target.value)}
            placeholder="Écris ton script ici..."
          />

          <div className="script-info">
            <span>{wordCount} mots</span>
            <span>{script.length} caractères</span>
            <span className={tooLong ? "warn" : ""}>
              ≈ {formatDuration(duration)} / {platformInfo.maxSeconds} s conseillées
            </span>
          </div>

          {tooLong && (
            <p className="message warn-message">
              Ton script dépasse la durée conseillée pour {platformInfo.label}. Pense à le raccourcir.
            </p>
          )}
          {error && <p className="message error-message">{error}</p>}
          {success && <p className="message success-message">{success}</p>}

          <button className="prepare-button" onClick={handleSave}>
            {projectId ? "Mettre à jour le projet" : "Sauvegarder le projet"}
          </button>

          <div className="voice-settings">
            <h3>2. Narration vocale 🎙️</h3>

            <label htmlFor="voice">Choisir une voix</label>
            <select
              id="voice"
              value={voiceURI}
              onChange={(e) => setVoiceURI(e.target.value)}
              disabled={visibleVoices.length === 0}
            >
              {visibleVoices.length === 0 && <option>Aucune voix disponible</option>}
              {visibleVoices.map((voice) => (
                <option key={voice.voiceURI} value={voice.voiceURI}>
                  {voice.name} ({voice.lang})
                </option>
              ))}
            </select>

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

            <div className="voice-buttons">
              <button onClick={handleSpeak} disabled={speaking}>
                ▶ Écouter
              </button>
              <button onClick={handleStop} disabled={!speaking}>
                ■ Arrêter
              </button>
            </div>
          </div>
        </section>

        <div className="side-column">
          <section className="media-upload">
            <h3>3. Importer un média</h3>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*"
              hidden
              onChange={handleMediaChange}
            />

            <button className="upload-button" onClick={() => fileInputRef.current?.click()}>
              📁 Choisir une image ou une vidéo
            </button>

            {media && (
              <button className="remove-media" onClick={handleRemoveMedia}>
                Supprimer le média
              </button>
            )}

            <p>Formats acceptés : images et vidéos. Le média n'est pas sauvegardé avec le projet.</p>
          </section>

          <section className="preview-panel">
            <h3>4. Aperçu vidéo</h3>

            <div className={`phone-preview${format === "16:9" ? " landscape" : ""}`}>
              <div className="phone-top">
                <span>● ● ●</span>
                <span>{platform}</span>
              </div>

              <div className="video-content">
                {media && mediaType?.startsWith("image/") && (
                  <img src={media} alt="Aperçu du média" />
                )}

                {media && mediaType?.startsWith("video/") && (
                  <video src={media} autoPlay loop muted playsInline />
                )}

                {script.trim() ? (
                  <p className="video-text">{script}</p>
                ) : (
                  !media && (
                    <div className="video-empty">
                      <span>🎬</span>
                      <p>Ton aperçu apparaîtra ici.</p>
                    </div>
                  )
                )}
              </div>

              <div className="phone-bottom">
                <span>♥</span>
                <span>💬</span>
                <span>➤</span>
              </div>
            </div>

            <p className="preview-description">Format vertical 9:16</p>
          </section>
        </div>
      </div>

      {/* TIMELINE DE MONTAGE */}
      <TimelineEditor
        items={timeline}
        onAdd={handleTimelineAdd}
        onRemove={handleRemoveTimelineItem}
        onMove={handleMoveTimelineItem}
        onResize={handleResizeTimelineItem}
        onRequestMedia={() => fileInputRef.current?.click()}
      />
    </div>
  );
}

export default Studio;
