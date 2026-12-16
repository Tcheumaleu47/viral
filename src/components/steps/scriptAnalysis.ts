import type { Platform } from "../../types";
import { PLATFORMS, estimateSeconds, formatDuration } from "./shared";

// Analyse d'un script de vidéo courte : gratuite, instantanée, faite dans le navigateur.

export type Level = "excellent" | "good" | "medium" | "bad";

export interface Check {
  label: string;
  ok: boolean;
  points: number; // points gagnés
  max: number; // points possibles
  tip: string; // conseil si ce n'est pas parfait
}

export interface Analysis {
  score: number; // 0 à 100
  level: Level;
  checks: Check[];
  seconds: number;
}

export const LEVELS: Record<Level, { label: string; emoji: string; color: string }> = {
  excellent: { label: "Excellent", emoji: "🏆", color: "#16c784" },
  good: { label: "Bon", emoji: "✅", color: "#7ddc6f" },
  medium: { label: "Moyen", emoji: "⚠️", color: "#f5c542" },
  bad: { label: "Mauvais", emoji: "❌", color: "#ff5c5c" },
};

const HOOK_WORDS =
  /(?<!\p{L})(pourquoi|comment|secret|personne|jamais|imagine|voici|voilà|savais|saviez|incroyable|choquant|vrai|erreur|arrête|attention|stop|top|meilleur|pire|enfin|découvre|regarde)(?!\p{L})/iu;
const CTA_WORDS =
  /(?<!\p{L})(abonne|abonnez|commente|commentez|commentaire|like|partage|partagez|suis-moi|suivez|dis-moi|dites-moi|écris|enregistre|sauvegarde|lien|team|et toi|et vous)(?!\p{L})/iu;
const YOU_WORDS = /(?<!\p{L})(?:tu|toi|te|ton|ta|tes|vous|votre|vos)(?!\p{L})|(?<!\p{L})t['’](?=\p{L})/giu;

function sentencesOf(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter((s) => /[\p{L}\p{N}]/u.test(s));
}

const wordsOf = (text: string) => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));

export function analyzeScript(script: string, platform: Platform, rate: number): Analysis {
  const info = PLATFORMS.find((p) => p.value === platform) ?? PLATFORMS[0];
  const text = script.trim();
  const sentences = sentencesOf(text);
  const words = wordsOf(text);
  const seconds = estimateSeconds(text, rate);
  const checks: Check[] = [];

  // 1. Durée (20 points)
  let durationPts = 20;
  let durationTip = "";
  if (seconds > info.maxSeconds) {
    durationPts = 0;
    durationTip = `Trop long : ${info.label} accepte au maximum ${formatDuration(info.maxSeconds)}.`;
  } else if (seconds > info.idealMax) {
    const over = (seconds - info.idealMax) / Math.max(info.maxSeconds - info.idealMax, 1);
    durationPts = Math.round(14 - over * 10);
    durationTip = `≈ ${formatDuration(seconds)} : la durée idéale sur ${info.label} est de ${info.idealMin} à ${info.idealMax} s. Plus court = plus de gens regardent jusqu'au bout.`;
  } else if (seconds < info.idealMin) {
    durationPts = 12;
    durationTip = `≈ ${formatDuration(seconds)} : un peu court, vise ${info.idealMin} à ${info.idealMax} s.`;
  }
  checks.push({ label: `Durée (≈ ${formatDuration(seconds)})`, ok: durationPts >= 18, points: durationPts, max: 20, tip: durationTip });

  // 2. Accroche : la première phrase (20 points)
  const first = sentences[0] ?? "";
  const firstWords = wordsOf(first).length;
  let hookPts = 0;
  if (firstWords > 0 && firstWords <= 14) hookPts += 8;
  else if (firstWords <= 20) hookPts += 4;
  if (/[?!]/.test(first)) hookPts += 5;
  if (HOOK_WORDS.test(first) || /\d/.test(first)) hookPts += 4;
  if (new RegExp(YOU_WORDS.source, "iu").test(first)) hookPts += 3;
  hookPts = Math.min(hookPts, 20);
  checks.push({
    label: "Accroche dans la 1re phrase",
    ok: hookPts >= 15,
    points: hookPts,
    max: 20,
    tip: "Les 2 premières secondes décident de tout : commence par une phrase courte (moins de 14 mots), une question, un chiffre ou une promesse forte.",
  });

  // 3. Phrases courtes (15 points)
  const avg = sentences.length ? words.length / sentences.length : 0;
  const longOnes = sentences.filter((s) => wordsOf(s).length > 25).length;
  let shortPts = avg <= 14 ? 15 : avg <= 18 ? 11 : avg <= 24 ? 6 : 2;
  shortPts = Math.max(0, shortPts - longOnes * 2);
  checks.push({
    label: `Phrases courtes (${Math.round(avg)} mots en moyenne)`,
    ok: shortPts >= 12,
    points: shortPts,
    max: 15,
    tip: `${longOnes ? `${longOnes} phrase(s) de plus de 25 mots. ` : ""}À l'oral, vise 8 à 14 mots par phrase : la voix sonne plus naturelle et le spectateur suit mieux.`,
  });

  // 4. Appel à l'action à la fin (15 points)
  const end = sentences.slice(-2).join(" ");
  const ctaPts = CTA_WORDS.test(end) ? 15 : /\?/.test(end) ? 9 : 0;
  checks.push({
    label: "Appel à l'action à la fin",
    ok: ctaPts >= 12,
    points: ctaPts,
    max: 15,
    tip: "Termine par une action claire : « Dis-moi en commentaire… », « Abonne-toi pour la suite », « Enregistre cette vidéo ».",
  });

  // 5. Parle au spectateur (10 points)
  const you = (text.match(YOU_WORDS) ?? []).length;
  const youRatio = words.length ? you / words.length : 0;
  const youPts = youRatio >= 0.03 ? 10 : youRatio >= 0.015 ? 6 : you > 0 ? 3 : 0;
  checks.push({
    label: "Parle directement au spectateur",
    ok: youPts >= 8,
    points: youPts,
    max: 10,
    tip: "Utilise « tu » ou « vous » plus souvent : le spectateur se sent concerné et reste.",
  });

  // 6. Vocabulaire varié (10 points)
  const counts = new Map<string, number>();
  words
    .map((w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""))
    .filter((w) => w.length > 4)
    .forEach((w) => counts.set(w, (counts.get(w) ?? 0) + 1));
  const repeated = [...counts.entries()].filter(([, n]) => n >= 4 && n / Math.max(words.length, 1) > 0.02).map(([w]) => w);
  const varietyPts = repeated.length === 0 ? 10 : repeated.length === 1 ? 6 : 2;
  checks.push({
    label: "Vocabulaire varié",
    ok: varietyPts >= 8,
    points: varietyPts,
    max: 10,
    tip: repeated.length ? `Mots trop répétés : ${repeated.slice(0, 4).join(", ")}.` : "",
  });

  // 7. Texte facile à lire pour la voix (10 points)
  const bad = [
    /\p{Extended_Pictographic}/u.test(text) && "émojis",
    /#\w/.test(text) && "hashtags",
    /https?:\/\/|www\./i.test(text) && "liens",
    /\b[A-Z]{5,}\b/.test(text) && "mots en MAJUSCULES",
    /[*_~`]/.test(text) && "symboles de mise en forme",
  ].filter((x): x is string => Boolean(x));
  const cleanPts = Math.max(0, 10 - bad.length * 4);
  checks.push({
    label: "Facile à lire pour la voix",
    ok: cleanPts >= 8,
    points: cleanPts,
    max: 10,
    tip: bad.length ? `La voix lit mal les ${bad.join(", ")} : enlève-les.` : "",
  });

  const score = Math.round(checks.reduce((sum, c) => sum + c.points, 0));
  const level: Level = score >= 85 ? "excellent" : score >= 70 ? "good" : score >= 50 ? "medium" : "bad";
  return { score, level, checks, seconds };
}