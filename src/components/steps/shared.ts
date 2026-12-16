import type { Platform } from "../../types";

export type ScriptMode = "inspire" | "text" | "none";

// maxSeconds = limite de la plateforme ; idealMin / idealMax = durée qui marche le mieux
export const PLATFORMS: { value: Platform; label: string; maxSeconds: number; idealMin: number; idealMax: number }[] = [
  { value: "TikTok", label: "TikTok", maxSeconds: 600, idealMin: 21, idealMax: 60 },
  { value: "Instagram", label: "Instagram Reels", maxSeconds: 180, idealMin: 30, idealMax: 90 },
  { value: "YouTube", label: "YouTube Shorts", maxSeconds: 180, idealMin: 15, idealMax: 60 },
];

export const WORDS_PER_MINUTE = 150;

export function countWords(text: string) {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

export function estimateSeconds(text: string, rate: number) {
  return ((countWords(text) / WORDS_PER_MINUTE) * 60) / rate;
}

export function formatDuration(seconds: number) {
  const s = Math.round(seconds);
  const m = Math.floor(s / 60);
  return m > 0 ? `${m} min ${String(s % 60).padStart(2, "0")} s` : `${s} s`;
}
