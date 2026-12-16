import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import type { SubtitleSettings } from "./SubtitleStep";
import type { ImageSettings } from "./ImagesStep";
import type { Beat } from "./beats";
import { getFile } from "./flowStore";

// Aperçu du Montage : hook d'intro, effets d'accroche et images indépendantes
// (mêmes calculs que server/story.js, pour que l'aperçu ressemble à la vraie vidéo)

export interface IntroTimeline {
  text: string;
  effect: "boom" | "soft";
  font: string;
  color: string;
  beats: number[];
  end: number;
  subtitles: boolean;
  voiceAfter: boolean;
  approx: boolean; // « auto » : la vraie fin est trouvée par le serveur
}

export function introTimeline(subs: SubtitleSettings, script: string, beat: Beat | null): IntroTimeline | null {
  const h = subs.introHook;
  if (!h?.on) return null;
  const fallback = script.trim().split(/\s+/).slice(0, 3).join(" ").replace(/[.,;:!?…]+$/, "");
  const text = (h.text.trim() || fallback).toLocaleUpperCase("fr-FR");
  if (!text) return null;
  const period = beat && beat.beats.length > 4 ? beat.period : 0.6;
  let beats = beat && beat.beats.length > 4 ? beat.beats.filter((b) => b > 0.05 && b < 40) : [];
  if (beats.length < 5) beats = Array.from({ length: 60 }, (_, i) => 0.3 + i * period);
  let count = h.length === "auto" ? 8 : Number(h.length);
  count = Math.min(Math.max(count, 3), 24, beats.length - 1);
  return {
    text,
    effect: h.effect,
    font: h.font,
    color: h.color,
    beats: beats.slice(0, count),
    end: Math.min(Math.max(beats[count] ?? 1, 1), 20),
    subtitles: h.subtitles,
    voiceAfter: h.voiceAfter,
    approx: h.length === "auto",
  };
}

// Taille de police du serveur, convertie en % de la largeur de l'aperçu (cqw)
function subSize(subs: SubtitleSettings, vertical: boolean) {
  const [W, H] = vertical ? [1080, 1920] : [1920, 1080];
  return { W, H, sub: (H * (vertical ? 0.042 : 0.078) * subs.size) / 100 };
}
const cqw = (px: number, W: number) => `${((px / W) * 100).toFixed(2)}cqw`;
const cleanWord = (w: string) => w.replace(/^[«"'(]+|[.,;:!?…»"')]+$/g, "").toLocaleUpperCase("fr-FR");

// Lit des images dans le stockage du navigateur et donne leurs adresses
function useStoredUrls(keys: string[]) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const signature = keys.join("|");
  useEffect(() => {
    let alive = true;
    const made: string[] = [];
    Promise.all(
      keys.map(async (k) => {
        const file = await getFile(k).catch(() => undefined);
        if (!file) return [k, ""] as const;
        const url = URL.createObjectURL(file);
        made.push(url);
        return [k, url] as const;
      }),
    ).then((pairs) => alive && setUrls(Object.fromEntries(pairs)));
    return () => {
      alive = false;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);
  return urls;
}

/* ---------- Images indépendantes (sous les sous-titres) ---------- */

const TINT_CSS: Record<string, string> = {
  none: "none",
  red: "grayscale(1) sepia(1) saturate(6) hue-rotate(-35deg)",
  gold: "grayscale(1) sepia(1) saturate(2.5) brightness(1.05)",
  blue: "grayscale(1) sepia(1) saturate(4) hue-rotate(180deg)",
  bw: "grayscale(1)",
};

export function PreviewCutouts({ time, total, imgs, vertical }: { time: number; total: number; imgs: ImageSettings; vertical: boolean }) {
  const cutouts = imgs.cutouts ?? [];
  const urls = useStoredUrls(cutouts.map((c) => `cutout-${c.id}`));
  const frameH = vertical ? 177.78 : 56.25; // hauteur de l'aperçu en cqw

  return (
    <>
      {cutouts.map((c) => {
        const url = urls[`cutout-${c.id}`];
        const end = c.duration > 0 ? Math.min(c.start + c.duration, total) : null;
        if (!url || time < c.start || (end !== null && time > end)) return null;
        const pIn = Math.min(1, Math.max(0, (time - c.start) / c.speed));
        const pOut = end !== null ? Math.min(1, Math.max(0, (end - time) / c.speed)) : 1;
        const p = Math.min(pIn, pOut);
        const e = 1 - (1 - p) ** 3;

        const moves: string[] = [];
        if (c.x === "center") moves.push("translateX(-50%)");
        if (c.y === "center") moves.push("translateY(-50%)");
        if (c.entrance === "bottom") moves.push(`translateY(${((1 - e) * frameH).toFixed(2)}cqw)`);
        if (c.entrance === "top") moves.push(`translateY(${(-(1 - e) * frameH).toFixed(2)}cqw)`);
        if (c.entrance === "left") moves.push(`translateX(${(-(1 - e) * 100).toFixed(2)}cqw)`);
        if (c.entrance === "right") moves.push(`translateX(${((1 - e) * 100).toFixed(2)}cqw)`);
        if (c.entrance === "pop") moves.push(`scale(${p < 0.7 ? 0.3 + (0.85 * p) / 0.7 : 1.15 - (0.15 * (p - 0.7)) / 0.3})`);

        const style: CSSProperties = {
          position: "absolute",
          height: `${c.height}%`,
          maxWidth: "92%",
          objectFit: "contain",
          objectPosition: `${c.x === "left" ? "left" : c.x === "right" ? "right" : "center"} ${c.y === "top" ? "top" : c.y === "center" ? "center" : "bottom"}`,
          ...(c.x === "left" ? { left: "4%" } : c.x === "right" ? { right: "4%" } : { left: "50%" }),
          ...(c.y === "bottom" ? { bottom: 0 } : c.y === "top" ? { top: "4%" } : { top: "50%" }),
          transform: moves.join(" ") || undefined,
          opacity: c.entrance === "fade" ? p : 1,
          filter: TINT_CSS[c.tint ?? "none"],
          pointerEvents: "none",
        };
        return <img key={c.id} src={url} alt="" style={style} />;
      })}
    </>
  );
}

/* ---------- Hook d'intro + effets d'accroche (par-dessus les sous-titres) ---------- */

export const EXTRA_KEYFRAMES = `
@keyframes vx-flash { from { opacity: 0.66 } to { opacity: 0 } }
@keyframes vx-boom { 0% { transform: translate(-50%, -50%) scale(0.2) rotate(-6deg) } 20% { transform: translate(-50%, -50%) scale(1.4) rotate(4deg) } 40%, 100% { transform: translate(-50%, -50%) scale(1) } }
@keyframes vx-soft { 0% { opacity: 0; transform: translate(-50%, -50%) scale(0.75) } 30% { opacity: 1; transform: translate(-50%, -50%) scale(1.12) } 100% { opacity: 1; transform: translate(-50%, -50%) scale(1.24) } }
@keyframes vx-letter-boom { 0% { opacity: 0 } 1% { opacity: 1; transform: scale(1) } 45% { opacity: 1; transform: scale(1.75) } 100% { opacity: 1; transform: scale(1) } }
@keyframes vx-letter-soft { from { opacity: 0; transform: scale(0.6) } to { opacity: 1; transform: scale(1) } }
`;

interface TimedWord { text: string; start: number; end: number; index: number }

interface PreviewHooksProps {
  time: number;
  words: TimedWord[];
  subs: SubtitleSettings;
  intro: IntroTimeline | null;
  vertical: boolean;
}

export function PreviewHooks({ time, words, subs, intro, vertical }: PreviewHooksProps) {
  const hooks = subs.hooks ?? [];
  const urls = useStoredUrls(hooks.filter((h) => h.target === "image" && h.image).map((h) => h.image as string));
  const { W, sub } = subSize(subs, vertical);
  const stroke = "0 0 3px #000, 0 0 6px #000, 0 3px 0 #000";

  // Instant de chaque effet (le mot est dit à w.start), arrêté quand le suivant du même genre commence
  const timed = hooks
    .map((h) => {
      const w = words.find((x) => x.index === h.word);
      return w ? { ...h, start: w.start, end: w.start + h.seconds, text: cleanWord(w.text) } : null;
    })
    .filter((h): h is NonNullable<typeof h> => h !== null)
    .sort((a, b) => a.start - b.start);
  timed.forEach((h, i) => {
    const next = timed.slice(i + 1).find((n) => (n.target === "image") === (h.target === "image"));
    if (next && next.start < h.end) h.end = Math.max(h.start + 0.3, next.start);
  });

  const out = [];

  // 1. Hook d'intro
  if (intro && time < intro.end) {
    const size = Math.min(sub * 2.6, (W * 0.9) / 1.12 / Math.max(1, intro.text.length * 0.62));
    let scale: number;
    if (intro.effect === "soft") scale = 0.32 + (0.68 * time) / intro.end;
    else {
      const times = [0, ...intro.beats.filter((b) => b > 0.15)];
      let idx = 0;
      times.forEach((t, i) => {
        if (time >= t) idx = i;
      });
      const s = times.length > 1 ? 0.32 + (0.68 * idx) / (times.length - 1) : 1;
      const since = time - times[idx];
      scale = since < 0.11 ? s * (1.12 - 0.12 * (since / 0.11)) : s;
    }
    out.push(
      <span
        key="intro"
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          transform: `translate(-50%, -50%) scale(${scale.toFixed(3)})`,
          whiteSpace: "nowrap",
          fontFamily: `"${intro.font}", serif`,
          fontWeight: 900,
          fontSize: cqw(size, W),
          color: intro.color,
          textShadow: stroke,
          pointerEvents: "none",
        }}
      >
        {intro.text}
      </span>,
    );
  }

  // 2. Effets d'accroche sur les mots
  for (const h of timed) {
    if (time < h.start || time >= h.end) continue;
    if (h.effect === "boom" && time - h.start < 0.25) {
      out.push(<span key={`fl${h.word}`} style={{ position: "absolute", inset: 0, background: "#fff", animation: "vx-flash 0.25s ease-out both", pointerEvents: "none" }} />);
    }
    const top = vertical ? "34%" : "20%";
    if (h.target === "image") {
      const url = h.image ? urls[h.image] : "";
      if (!url) continue;
      out.push(
        <img
          key={`hi${h.word}`}
          src={url}
          alt=""
          style={{
            position: "absolute",
            left: "50%",
            top: vertical ? "40%" : "45%",
            maxWidth: "78%",
            maxHeight: vertical ? "42%" : "62%",
            objectFit: "contain",
            animation: h.effect === "boom" ? "vx-boom 0.6s cubic-bezier(0.2, 1.4, 0.4, 1) both" : `vx-soft ${h.end - h.start}s ease-out both`,
            pointerEvents: "none",
          }}
        />,
      );
      continue;
    }
    const grow = h.target === "letters" ? 1.15 : h.effect === "boom" ? 1.4 : 1.24;
    const big = Math.min(sub * 2.3, (W * 0.9) / grow / Math.max(1, h.text.length * 0.62));
    const base: CSSProperties = {
      position: "absolute",
      left: "50%",
      top,
      whiteSpace: "nowrap",
      fontFamily: `"${subs.font}", sans-serif`,
      fontWeight: 900,
      fontSize: cqw(big, W),
      color: subs.highlight,
      textShadow: stroke,
      pointerEvents: "none",
    };
    if (h.target === "word") {
      out.push(
        <span
          key={`hw${h.word}`}
          style={{ ...base, animation: h.effect === "boom" ? "vx-boom 0.6s cubic-bezier(0.2, 1.4, 0.4, 1) both" : `vx-soft ${h.end - h.start}s ease-out both` }}
        >
          {h.text}
        </span>,
      );
    } else {
      const step = h.effect === "boom" ? 55 : 85;
      out.push(
        <span key={`hl${h.word}`} style={{ ...base, transform: "translate(-50%, -50%)" }}>
          {[...h.text].map((ch, j) => (
            <span
              key={j}
              style={{
                display: "inline-block",
                opacity: 0,
                animation: `${h.effect === "boom" ? "vx-letter-boom 0.2s" : "vx-letter-soft 0.3s"} ease-out ${j * step}ms both`,
              }}
            >
              {ch}
            </span>
          ))}
        </span>,
      );
    }
  }
  return <>{out}</>;
}