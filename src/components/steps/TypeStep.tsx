import TypeIllus from "./TypeIllus";

interface TypeStepProps {
  onChoose: () => void;
  onStory: () => void;
  onVector: () => void;
  onSubs: () => void;
}

const VIDEO_TYPES = [
  {
    number: "01",
    title: "Texte → Vidéo",
    text: "Crée ta vidéo avec le studio par scènes.",
    from: "📝",
    to: "🎬",
    available: true,
  },
  {
    number: "★",
    title: "Récit en images",
    text: "Images en rythme, titre animé, sous-titres, son et export MP4.",
    from: "🖼️",
    to: "🎬",
    available: true,
    story: true,
  },
  {
    number: "02",
    title: "Vidéo → Shorts (clipping)",
    text: "Découpe une longue vidéo en extraits courts.",
    from: "🎞️",
    to: "📱",
    available: false,
  },
  {
    number: "03",
    title: "Conversation → Vidéo",
    text: "Mets en scène un échange de messages.",
    from: "💬",
    to: "🎬",
    available: false,
  },
  {
    number: "04",
    title: "Audio → Vidéo",
    text: "Illustre un enregistrement avec tes visuels.",
    from: "🎙️",
    to: "🎬",
    available: false,
  },
  {
    number: "05",
    title: "Sous-titres IA",
    text: "Ajoute le texte parlé à l'écran.",
    from: "🎥",
    to: "💬",
    available: true,
    subs: true,
  },
  {
    number: "06",
    title: "Combat animé 2D",
    text: "Crée des combats « A vs B » animés, prêts pour TikTok.",
    from: "✏️",
    to: "🧑‍🎨",
    available: true,
    vector: true,
  },
];

function TypeStep({ onChoose, onStory, onVector, onSubs }: TypeStepProps) {
  return (
    <section className="wizard-card">
      <header className="wizard-card-head">
        <span className="wizard-num">01</span>
        <div>
          <h2>Quel type de vidéo veux-tu créer ?</h2>
          <p>Choisis le mode de création adapté à ton besoin.</p>
        </div>
      </header>

      <div className="wizard-types">
        {VIDEO_TYPES.map((type) => (
          <article
            key={type.number}
            className={type.available ? "wizard-type available" : "wizard-type"}
          >
            {type.available ? (
              <span className="wizard-badge new">✦ Disponible</span>
            ) : (
              <span className="wizard-badge">Bientôt</span>
            )}

            <TypeIllus title={type.title} />

            <small>{type.number}</small>
            <h3>{type.title}</h3>
            <p>{type.text}</p>

            <button disabled={!type.available} onClick={"story" in type ? onStory : "vector" in type ? onVector : "subs" in type ? onSubs : onChoose}>
              {type.available ? "▶ Ouvrir le studio" : "Bientôt disponible"}
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}

export default TypeStep;
