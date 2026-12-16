#!/usr/bin/env python3
# Étape Voix : seulement tes voix ElevenLabs (avatars manga, langues, favoris, effets)
import os, sys

ROOT = os.path.expanduser("~/viral")
STEP = os.path.join(ROOT, "src/components/steps/VoiceStep.tsx")
SERVER = os.path.join(ROOT, "server/elevenlabs.js")


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def write(p, s):
    with open(p, "w", encoding="utf-8") as f:
        f.write(s)


errors = []

# ---------- 1. Serveur : langue, genre, âge, accent, usage de chaque voix ----------
srv = read(SERVER)
if "function voiceInfo(" in srv:
    print("Serveur : Déjà installé")
    new_srv = srv
else:
    start = srv.find("    .map((v) => ({")
    end = srv.find("  voicesCache = { at: Date.now(), list };")
    anchor = "let voicesCache = { at: 0, list: [] };"
    if start < 0 or end < 0 or anchor not in srv:
        errors.append("server/elevenlabs.js : bloc de la liste des voix introuvable")
        new_srv = srv
    else:
        helper = '''const LANG_NAMES = { french: "fr", english: "en", spanish: "es", german: "de", italian: "it", portuguese: "pt", arabic: "ar", dutch: "nl", polish: "pl", russian: "ru", turkish: "tr", japanese: "ja", korean: "ko", chinese: "zh", hindi: "hi", swedish: "sv" };
const ENGLISH_ACCENTS = ["american", "british", "australian", "irish", "canadian", "english", "us", "uk"];
const str = (x) => (typeof x === "string" ? x.trim() : "");

// Fiche d'une voix : langue (fr, en...), genre, âge, accent, usage, description
function voiceInfo(v) {
  const labels = v.labels && typeof v.labels === "object" ? v.labels : {};
  const verified = Array.isArray(v.verified_languages) ? v.verified_languages : [];
  const raw = [str(labels.language), str(v.fine_tuning?.language), str(verified[0]?.language)].find(Boolean) || "";
  let language = raw.toLowerCase();
  if (language.length > 3) language = LANG_NAMES[language] || "xx";
  language = language.slice(0, 2);
  const accent = str(labels.accent).toLowerCase();
  if (!language) language = ENGLISH_ACCENTS.some((a) => accent.includes(a)) ? "en" : accent.includes("french") || accent.includes("parisian") ? "fr" : "xx";
  return {
    gender: str(labels.gender).toLowerCase(),
    age: str(labels.age).toLowerCase(),
    accent,
    useCase: str(labels.use_case || labels["use case"]).toLowerCase(),
    description: str(labels.description || labels.descriptive).toLowerCase(),
    language,
  };
}

'''
        new_map = '''    .map((v) => ({
      id: v.voice_id,
      name: v.name,
      category: typeof v.category === "string" ? v.category : "",
      labels: v.labels && typeof v.labels === "object" ? Object.values(v.labels).filter((x) => typeof x === "string").slice(0, 3) : [],
      preview: typeof v.preview_url === "string" && v.preview_url.startsWith("https://") ? v.preview_url : "",
      ...voiceInfo(v),
    }));
'''
        new_srv = srv[:start] + new_map + srv[end:]
        new_srv = new_srv.replace(anchor, helper + anchor, 1)

# ---------- 2. Étape Voix ----------
step = read(STEP)
if "ElevenGallery" in step:
    print("VoiceStep : Déjà installé")
    new_step = step
else:
    new_step = step
    reps = [
        (
            'import { useEffect, useRef, useState } from "react";',
            'import { useCallback, useEffect, useRef, useState } from "react";',
        ),
        (
            'import VoiceAvatar from "./VoiceAvatar";',
            'import VoiceAvatar from "./VoiceAvatar";\nimport ElevenGallery, { type ElevenVoice } from "./ElevenGallery";',
        ),
        (
            "useState<{ id: string; name: string; category: string; labels: string[]; preview: string }[]>([]);",
            "useState<ElevenVoice[]>([]);",
        ),
        (
            "  const hasScript = mode !== \"none\" && script.trim().length > 0;\n",
            "  const hasScript = mode !== \"none\" && script.trim().length > 0;\n"
            "  const pickEleven = useCallback((key: string) => setVoiceURI(VOICE_PREFIX + key), [setVoiceURI]);\n",
        ),
        (
            "<p>Écoute les voix gratuites, puis choisis celle de ta vidéo.</p>",
            "<p>Écoute tes voix, mets tes préférées en favori ⭐, puis choisis celle de ta vidéo.</p>",
        ),
        (
            '      <h3 className="voice-subtitle">Galerie des voix</h3>',
            '      {elevenState !== "on" && (\n      <>\n      <h3 className="voice-subtitle">Galerie des voix</h3>',
        ),
        (
            '      </div>\n\n      <h3 className="voice-subtitle">Mes voix ElevenLabs ✨</h3>',
            '      </div>\n      </>\n      )}\n\n      <h3 className="voice-subtitle">Mes voix ElevenLabs ✨</h3>',
        ),
        (
            "        Ces voix sont générées sur ton ordinateur, gratuitement. La première écoute d'un texte\n"
            "        prend quelques secondes, puis elle est gardée en mémoire.",
            "        ▶ Écouter sur une carte est gratuit (extrait d'ElevenLabs). « Écouter mon script » et la vidéo\n"
            "        utilisent tes crédits ElevenLabs (1 caractère = 1 crédit) ; le même texte n'est jamais payé deux fois.",
        ),
    ]
    for old, new in reps:
        if new_step.count(old) != 1:
            errors.append("VoiceStep.tsx : texte introuvable → " + old.strip().splitlines()[0][:70])
        else:
            new_step = new_step.replace(old, new, 1)

    # Remplace l'ancienne grille ElevenLabs par la nouvelle galerie
    a = new_step.find('      {elevenState === "on" && (\n        <div className="voice-gallery">')
    b = new_step.find("      {error && <p", a if a >= 0 else 0)
    if a < 0 or b < 0:
        errors.append("VoiceStep.tsx : ancienne grille ElevenLabs introuvable")
    else:
        gallery = '''      {elevenState === "on" && (
        <ElevenGallery
          voices={eleven}
          selected={selected}
          playingId={playingId}
          onPlay={playPreview}
          onStop={stopAudio}
          onPick={pickEleven}
        />
      )}

'''
        new_step = new_step[:a] + gallery + new_step[b:]

# ---------- 3. Fichiers nouveaux présents ? ----------
for name in ["ElevenGallery.tsx", "elevenGallery.css", "elevenAvatar.ts"]:
    if not os.path.exists(os.path.join(ROOT, "src/components/steps", name)):
        errors.append("Fichier manquant : src/components/steps/" + name)
if not os.path.isdir(os.path.join(ROOT, "node_modules/@dicebear/collection")):
    errors.append("Paquet manquant : lance d'abord  cd ~/viral && npm install @dicebear/core @dicebear/collection")

if errors:
    print("ERREUR, rien n'a été modifié :")
    for e in errors:
        print("  -", e)
    sys.exit(1)

if new_srv != srv:
    write(SERVER, new_srv)
    print("Serveur : OK")
if new_step != step:
    write(STEP, new_step)
    print("VoiceStep : OK")
