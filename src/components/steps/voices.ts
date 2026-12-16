export const VOICE_PREFIX = "local:";
export const DEFAULT_VOICE = "morphee";

// Passe à true après avoir mis tes images dans public/voices/ (morphee.png, tom.png, ...)
export const USE_CUSTOM_IMAGES = false;

export const VOICES: { id: string; name: string; hint: string }[] = [
  { id: "morphee", name: "Morphée", hint: "Grave et calme" },
  { id: "tom", name: "Tom", hint: "Voix masculine" },
  { id: "siwis", name: "Siwis", hint: "Voix féminine" },
  { id: "upmc", name: "Upmc", hint: "Voix de base" },
  { id: "mls", name: "Mls", hint: "Voix de base" },
  { id: "gilles", name: "Gilles", hint: "Qualité réduite, très rapide" },
];

// Couleurs de l'avatar de chaque voix
export const VOICE_COLORS: Record<string, [string, string]> = {
  morphee: ["#1f2937", "#6d28d9"],
  tom: ["#0ea5e9", "#1d4ed8"],
  siwis: ["#f472b6", "#fb923c"],
  upmc: ["#34d399", "#0f766e"],
  mls: ["#f59e0b", "#ef4444"],
  gilles: ["#a3e635", "#16a34a"],
};

export const SAMPLE_TEXT = "Bonjour ! Voici ma voix pour ta prochaine vidéo. Qu'en penses-tu ?";

export function voiceLabel(id: string) {
  return VOICES.find((voice) => voice.id === id)?.name ?? id;
}
