import { useRef } from "react";
import type { ChangeEvent, DragEvent } from "react";
import type { MediaItem } from "../../types";

interface MediaStepProps {
  media: MediaItem[];
  onAdd: (files: FileList) => void;
  onRemove: (id: string) => void;
}

function MediaStep({ media, onAdd, onRemove }: MediaStepProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    if (event.target.files && event.target.files.length > 0) {
      onAdd(event.target.files);
    }
    event.target.value = "";
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (event.dataTransfer.files.length > 0) {
      onAdd(event.dataTransfer.files);
    }
  }

  return (
    <section className="wizard-card">
      <header className="wizard-card-head">
        <span className="wizard-num">05</span>
        <div>
          <h2>Images et vidéos</h2>
          <p>Ajoute les médias de ta vidéo. Tu les organiseras à l'étape Montage.</p>
        </div>
      </header>

      <input
        ref={inputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        hidden
        onChange={handleChange}
      />

      <div
        className="media-drop"
        onDragOver={(event) => event.preventDefault()}
        onDrop={handleDrop}
      >
        <span aria-hidden="true">📁</span>
        <p>Glisse tes fichiers ici, ou</p>
        <button className="step-action" onClick={() => inputRef.current?.click()}>
          Choisir des images ou des vidéos
        </button>
      </div>

      {media.length === 0 ? (
        <p className="step-info">
          Aucun média pour l'instant. Cette étape est facultative : tu peux passer directement
          au montage.
        </p>
      ) : (
        <div className="media-grid">
          {media.map((item) => (
            <figure key={item.id} className="media-tile">
              {item.kind === "image" ? (
                <img src={item.url} alt={item.name} />
              ) : (
                <video src={item.url} muted playsInline />
              )}
              <figcaption title={item.name}>{item.name}</figcaption>
              <button
                aria-label={`Retirer ${item.name}`}
                title="Retirer"
                onClick={() => onRemove(item.id)}
              >
                ✕
              </button>
            </figure>
          ))}
        </div>
      )}

      <p className="step-hint">
        Les fichiers restent dans ton navigateur : ils ne sont pas sauvegardés avec le projet.
      </p>
    </section>
  );
}

export default MediaStep;
