import { useState } from "react";
import type { Platform } from "../../types";
import { PLATFORMS, countWords, estimateSeconds, formatDuration } from "./shared";
import type { ScriptMode } from "./shared";

interface ScriptStepProps {
  mode: ScriptMode;
  setMode: (mode: ScriptMode) => void;
  title: string;
  setTitle: (value: string) => void;
  platform: Platform;
  setPlatform: (value: Platform) => void;
  script: string;
  setScript: (value: string) => void;
  rate: number;
}

const MODES: { value: ScriptMode; icon: string; label: string; hint: string }[] = [
  { value: "inspire", icon: "✨", label: "Idée vers script", hint: "L'IA écrit un script à partir de ton idée" },
  { value: "text", icon: "📝", label: "Mon texte", hint: "Écris ou colle ton propre texte" },
  { value: "none", icon: "🎞️", label: "Sans texte", hint: "Une vidéo sans narration" },
];

function ScriptStep({
  mode,
  setMode,
  title,
  setTitle,
  platform,
  setPlatform,
  script,
  setScript,
  rate,
}: ScriptStepProps) {
  const [idea, setIdea] = useState("");
  const [tone, setTone] = useState("Dynamique");
  const [seconds, setSeconds] = useState(45);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");

  const platformInfo = PLATFORMS.find((p) => p.value === platform) ?? PLATFORMS[0];
  const duration = estimateSeconds(script, rate);
  const tooLong = duration > platformInfo.maxSeconds;

  async function handleGenerate() {
    if (!idea.trim()) {
      setError("Décris d'abord ton idée de vidéo.");
      return;
    }
    if (script.trim() && !window.confirm("Remplacer le texte actuel par le script généré ?")) {
      return;
    }

    setError("");
    setGenerating(true);

    try {
      const response = await fetch("/api/generate-script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idea, platform, tone, seconds }),
      });
      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "La génération a échoué.");
        return;
      }
      setScript(data.script);
    } catch {
      setError("Le serveur ne répond pas. Lance « npm run server » dans un second terminal.");
    } finally {
      setGenerating(false);
    }
  }

  return (
    <section className="wizard-card">
      <header className="wizard-card-head">
        <span className="wizard-num">03</span>
        <div>
          <h2>Script / Texte</h2>
          <p>Écris ton texte ou demande une proposition.</p>
        </div>
      </header>

      <div className="step-fields">
        <div>
          <label htmlFor="project-title">Titre du projet</label>
          <input
            id="project-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex : 3 astuces pour mieux dormir"
          />
        </div>

        <div>
          <label htmlFor="project-platform">Plateforme</label>
          <select
            id="project-platform"
            value={platform}
            onChange={(e) => setPlatform(e.target.value as Platform)}
          >
            {PLATFORMS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mode-cards">
        {MODES.map((item) => (
          <button
            key={item.value}
            className={mode === item.value ? "mode-card selected" : "mode-card"}
            aria-pressed={mode === item.value}
            onClick={() => setMode(item.value)}
          >
            <span className="mode-icon" aria-hidden="true">
              {item.icon}
            </span>
            <strong>{item.label}</strong>
            <small>{item.hint}</small>
          </button>
        ))}
      </div>

      {mode === "inspire" && (
        <div className="step-block">
          <label htmlFor="idea">✨ Décris ton idée</label>
          <textarea
            id="idea"
            rows={3}
            value={idea}
            onChange={(e) => {
              setIdea(e.target.value);
              setError("");
            }}
            placeholder="Ex : comment mieux organiser sa semaine"
            maxLength={500}
          />

          <div className="step-fields">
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

          {error && <p className="message error-message">{error}</p>}

          <button className="step-action" onClick={handleGenerate} disabled={generating}>
            {generating ? "Génération en cours…" : "✨ Proposer un script"}
          </button>
        </div>
      )}

      {mode === "inspire" && script.trim() && (
        <div className="step-block">
          <label htmlFor="script-result">Ton script (modifiable)</label>
          <textarea
            id="script-result"
            rows={9}
            value={script}
            onChange={(e) => setScript(e.target.value)}
          />
        </div>
      )}

      {mode === "text" && (
        <div className="step-block">
          <label htmlFor="script-own">Ton texte</label>
          <textarea
            id="script-own"
            rows={9}
            value={script}
            onChange={(e) => setScript(e.target.value)}
            placeholder="Écris ton script ici..."
          />
        </div>
      )}

      {mode === "none" && (
        <p className="step-info">
          Ta vidéo n'aura ni narration ni texte à l'écran. Tu pourras quand même ajouter des
          images et des vidéos, puis les organiser dans le montage.
        </p>
      )}

      {mode !== "none" && (
        <>
          <div className="script-info">
            <span>{countWords(script)} mots</span>
            <span>{script.length} caractères</span>
            <span className={tooLong ? "warn" : ""}>
              ≈ {formatDuration(duration)} · idéal {platformInfo.idealMin}–{platformInfo.idealMax} s · max {formatDuration(platformInfo.maxSeconds)}
            </span>
          </div>

          {tooLong && (
            <p className="message warn-message">
              Ton script dépasse la durée maximale de {platformInfo.label} ({formatDuration(platformInfo.maxSeconds)}).
              Raccourcis-le, sinon la plateforme refusera la vidéo.
            </p>
          )}
        </>
      )}
    </section>
  );
}

export default ScriptStep;
