import { createAvatar } from "@dicebear/core";
import { lorelei } from "@dicebear/collection";

// Avatars style manga « Lorelei » (dessins de Lisa Wischofsky, licence CC0 : libres d'usage).
// Le même identifiant de voix donne toujours le même visage.

const SHORT_HAIR = ["variant01", "variant02", "variant03", "variant04", "variant05", "variant06", "variant07", "variant08", "variant09", "variant11", "variant12", "variant22", "variant27", "variant39", "variant43", "variant44", "variant47"] as const;
const LONG_HAIR = ["variant10", "variant13", "variant14", "variant15", "variant16", "variant17", "variant18", "variant19", "variant20", "variant21", "variant23", "variant24", "variant26", "variant29", "variant30", "variant31", "variant32", "variant33", "variant35", "variant37", "variant38", "variant40", "variant41", "variant42", "variant45", "variant46", "variant48"] as const;
const HAIR_COLORS = ["1b1b2f", "2b2d6e", "ff6fae", "b38cff", "38c9e8", "e8e8f0", "e2404f", "f5c85a", "5a3a2e"];
const SKIN_COLORS = ["ffe0cc", "f6cfae", "e0a985", "b57a55", "8a5636"];
const BACKGROUNDS = [
  ["7c5cf5", "35d6b0"],
  ["ff6fae", "ffb86b"],
  ["38c9e8", "7c5cf5"],
  ["f5c85a", "ff6f61"],
  ["35d6b0", "2b6ef5"],
  ["b38cff", "ff6fae"],
];

export function hashOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const cache = new Map<string, string>();

export function elevenAvatar(id: string, gender: string): string {
  const key = id + "|" + gender;
  const known = cache.get(key);
  if (known) return known;

  const female = gender === "female";
  const male = gender === "male";
  const uri = createAvatar(lorelei, {
    seed: id,
    hair: female ? [...LONG_HAIR] : male ? [...SHORT_HAIR] : [...SHORT_HAIR, ...LONG_HAIR],
    hairColor: HAIR_COLORS,
    skinColor: SKIN_COLORS,
    beardProbability: male ? 12 : 0,
    earringsProbability: female ? 40 : 0,
    hairAccessoriesProbability: female ? 15 : 0,
    frecklesProbability: 15,
    glassesProbability: 10,
    mouth: ["happy01", "happy02", "happy03", "happy04", "happy05", "happy06", "happy07", "happy08", "happy09", "happy10", "happy11", "happy12", "happy13", "happy14", "happy15", "happy16", "happy17", "happy18"],
    backgroundColor: BACKGROUNDS[hashOf(id) % BACKGROUNDS.length],
    backgroundType: ["gradientLinear"],
    backgroundRotation: [0, 360],
  }).toDataUri();

  cache.set(key, uri);
  return uri;
}
