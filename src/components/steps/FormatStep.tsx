import { useState } from "react";
import type { Format } from "../../types";

interface FormatStepProps {
  format: Format;
  setFormat: (value: Format) => void;
}

function FormatStep({ format, setFormat }: FormatStepProps) {
  return (
    <>
      <h1 className="wizard-title">Texte → Vidéo</h1>

      <section className="wizard-card">
        <header className="wizard-card-head">
          <span className="wizard-num">02</span>
          <div>
            <h2>Format de la vidéo</h2>
            <p>Où vas-tu publier ta vidéo ?</p>
          </div>
        </header>

        <div className="wizard-formats">
          <button
            className={format === "16:9" ? "wizard-format selected" : "wizard-format"}
            aria-pressed={format === "16:9"}
            onClick={() => setFormat("16:9")}
          >
            <FormatVideo src="youtube.mp4" wide />
            <span>
              <strong>🖥️ 16:9 · Large</strong>
              <small>Conseillé pour YouTube</small>
              <small style={{ color: "#a5a8c0" }}>Edit cinéma : fond flou, bandes noires, mouvements doux</small>
            </span>
          </button>

          <button
            className={format === "9:16" ? "wizard-format selected" : "wizard-format"}
            aria-pressed={format === "9:16"}
            onClick={() => setFormat("9:16")}
          >
            <FormatVideo src="tiktok.mp4" />
            <span>
              <strong>📱 9:16 · Vertical</strong>
              <small>Conseillé pour TikTok, Reels et Shorts</small>
              <small style={{ color: "#a5a8c0" }}>Edit dynamique : coupes rapides, punch, flash</small>
            </span>
          </button>
        </div>
      </section>
    </>
  );
}

// Petit écran qui montre un exemple d'edit (vidéos créées par creer-formats.sh)
function FormatVideo({ src, wide }: { src: string; wide?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className={`wizard-format-shape ${wide ? "wide" : "tall"}`} />;
  return (
    <video
      src={`${import.meta.env.BASE_URL}formats/${src}`}
      autoPlay
      muted
      loop
      playsInline
      onError={() => setFailed(true)}
      style={{
        width: wide ? 240 : 112, aspectRatio: wide ? "16 / 9" : "9 / 16", flex: "none", objectFit: "cover", background: "#000",
        border: "3px solid #2a2f45", borderRadius: wide ? 12 : 16, boxShadow: "0 10px 26px rgba(0,0,0,0.5)",
      }}
    />
  );
}

export default FormatStep;
