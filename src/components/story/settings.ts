export interface Look {
  brightness: number;
  contrast: number;
  saturation: number;
  sepia: boolean;
  vignette: boolean;
}

export interface Picture {
  key: string;
  file: File;
  url: string;
}

export const LOOKS: { name: string; look: Look }[] = [
  { name: "Sombre contrasté", look: { brightness: -0.08, contrast: 1.3, saturation: 0.55, sepia: false, vignette: true } },
  { name: "Couleurs profondes", look: { brightness: -0.1, contrast: 1.35, saturation: 1.05, sepia: false, vignette: true } },
  { name: "Presque sans couleur", look: { brightness: -0.06, contrast: 1.45, saturation: 0.15, sepia: false, vignette: true } },
  { name: "Ancien (sépia)", look: { brightness: -0.1, contrast: 1.2, saturation: 0.6, sepia: true, vignette: true } },
  { name: "Original", look: { brightness: 0, contrast: 1, saturation: 1, sepia: false, vignette: false } },
];

export const DEFAULTS = {
  title: "",
  script: "",
  voice: "morphee",
  speed: 1,
  voiceAfterIntro: true,
  duration: 45,
  imageSeconds: 0.7,
  introSeconds: 5,
  format: "band",
  fit: "cover",
  look: LOOKS[0].look,
  overlayStart: 11,
  overlayFade: 1.5,
  overlayHeight: 85,
  overlayX: "left",
  overlayY: "bottom",
  sound: "none",
  libraryMusic: "",
  musicVolume: 25,
  voiceVolume: 100,
  subtitles: true,
  uppercase: true,
  subtitleSize: 100,
};

export type StorySettings = typeof DEFAULTS;

export function loadSettings(key: string): StorySettings {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
    return { ...DEFAULTS, ...saved, look: { ...DEFAULTS.look, ...saved?.look } };
  } catch {
    return DEFAULTS;
  }
}
