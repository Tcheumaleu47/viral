export const VOICE_PREFIX = "openai:";
export const DEFAULT_VOICE = "onyx";

export interface VoicePreset {
  id: string;
  name: string;
  vibe: string;
  recommendedSpeed: number;
}

export const VOICE_PRESETS: VoicePreset[] = [
  { id: "onyx", name: "Onyx", vibe: "Grave, posé, docu / mystère", recommendedSpeed: 1.0 },
  { id: "ash", name: "Ash", vibe: "Direct, sec, narration claire", recommendedSpeed: 1.05 },
  { id: "fable", name: "Fable", vibe: "Conteur, posé, histoire", recommendedSpeed: 0.95 },
  { id: "cedar", name: "Cedar", vibe: "Chaleureux et sérieux", recommendedSpeed: 1.0 },
  { id: "marin", name: "Marin", vibe: "Fluide, moderne, studio", recommendedSpeed: 1.05 },
  { id: "ballad", name: "Ballad", vibe: "Doux, introspectif, émotion", recommendedSpeed: 0.95 },
];

export const OPENAI_VOICES = VOICE_PRESETS.map((v) => v.id);

export const VOICE_STYLES: { id: string; label: string; icon: string; instructions: string }[] = [
  {
    id: "tiktok-serieux",
    label: "TikTok Sérieux",
    icon: "🎯",
    instructions:
      "Parle avec un ton sérieux, posé et crédible, comme un créateur TikTok spécialisé en analyse ou histoire. Articulation nette, rythme maîtrisé, zéro effet exagéré, légère pause avant la chute.",
  },
  {
    id: "dark-lore",
    label: "Sombre & Tendu",
    icon: "🌑",
    instructions:
      "Adopte un ton grave, calme et sérieux, avec une tension retenue. Parle un peu plus lentement sur les phrases clés, marque des pauses courtes aux points et tire-ts, sans crier ni surjouer.",
  },
  {
    id: "documentaire",
    label: "Documentaire",
    icon: "🎬",
    instructions:
      "Voix posée, objective et captivante de documentaire. Rythme régulier, diction précise, ton d'autorité tranquille qui retient l'attention jusqu'à la fin.",
  },
  {
    id: "analyse-rapide",
    label: "Analyse Rythmée",
    icon: "⚡",
    instructions:
      "Ton sérieux et direct mais avec un rythme vif et précis pour format court vertical. Coupe court entre les idées, appuie sur les mots importants avec naturel.",
  },
];

export const SAMPLE_TEXT =
  "Personne n'avait prévu ce qui allait se passer ensuite. Pourtant, tout était déjà écrit. Regarde bien ce détail.";

export function styleInstructions(styleId: string) {
  return VOICE_STYLES.find((style) => style.id === styleId)?.instructions ?? "";
}

export function voiceLabel(id: string) {
  return VOICE_PRESETS.find((v) => v.id === id)?.name ?? id.charAt(0).toUpperCase() + id.slice(1);
}

export function voiceVibe(id: string) {
  return VOICE_PRESETS.find((v) => v.id === id)?.vibe ?? "";
}

export function voiceRecommendedSpeed(id: string) {
  return VOICE_PRESETS.find((v) => v.id === id)?.recommendedSpeed ?? 1.0;
}
