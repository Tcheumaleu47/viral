#!/usr/bin/env python3
# Extraits des voix ElevenLabs : passent par ton serveur (toujours lisibles)
import os, sys

ROOT = os.path.expanduser("~/viral")
ELEVEN = os.path.join(ROOT, "server/elevenlabs.js")
INDEX = os.path.join(ROOT, "server/index.js")
GALLERY = os.path.join(ROOT, "src/components/steps/ElevenGallery.tsx")


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def write(p, s):
    with open(p, "w", encoding="utf-8") as f:
        f.write(s)


PREVIEW_CODE = r'''

// GET /api/eleven/preview?id=XXX : l'extrait d'une voix, téléchargé par le serveur puis gardé sur le disque.
// 1) l'extrait officiel d'ElevenLabs (gratuit) ; 2) s'il n'existe pas ou ne marche pas :
//    une phrase courte générée une seule fois (environ 40 crédits), puis gardée pour toujours.
const SAMPLE_TEXT = "Salut ! Voici ma voix pour tes vidéos.";

export async function handleElevenPreview(req, res) {
  const id = new URL(req.url, "http://localhost").searchParams.get("id") || "";
  if (!/^[A-Za-z0-9]{8,40}$/.test(id)) return json(res, 400, { error: "Voix inconnue." });
  if (!elevenEnabled()) return json(res, 400, { error: "Clé ElevenLabs manquante." });

  const file = path.join(CACHE_DIR, `preview-${id}.mp3`);
  try {
    if (!fs.existsSync(file)) {
      const voice = (await listElevenVoices()).find((v) => v.id === id);
      let ok = false;

      if (voice?.preview) {
        try {
          const url = new URL(voice.preview);
          const headers = url.hostname === "api.elevenlabs.io" ? { "xi-api-key": KEY } : {};
          const response = await fetch(url, { headers });
          if (response.ok) {
            const tmp = `${file}.src`;
            fs.writeFileSync(tmp, Buffer.from(await response.arrayBuffer()));
            try {
              // Converti en MP3 : le navigateur peut toujours le lire
              await ffmpeg(["-i", tmp, "-vn", "-ac", "2", "-ar", "44100", "-b:a", "128k", file]);
              ok = true;
            } finally {
              fs.rmSync(tmp, { force: true });
            }
          }
        } catch {
          ok = false;
        }
      }

      if (!ok) {
        fs.rmSync(file, { force: true });
        fs.copyFileSync(await elevenSpeak(SAMPLE_TEXT, "el:" + id, 1), file);
        console.log(`Extrait généré pour la voix ${id} (${SAMPLE_TEXT.length} crédits, une seule fois)`);
      }
    }

    const data = fs.readFileSync(file);
    res.writeHead(200, { "Content-Type": "audio/mpeg", "Content-Length": data.length, "Cache-Control": "private, max-age=86400" });
    return res.end(data);
  } catch (error) {
    return json(res, 502, { error: error instanceof Error ? error.message : "Extrait indisponible." });
  }
}
'''

errors = []
eleven = read(ELEVEN)
index = read(INDEX)
gallery = read(GALLERY)
new_eleven, new_index, new_gallery = eleven, index, gallery

# 1. Serveur : fonction d'extrait
if "handleElevenPreview" in eleven:
    print("elevenlabs.js : Déjà installé")
else:
    new_eleven = eleven.rstrip() + PREVIEW_CODE

# 2. Serveur : route
if "handleElevenPreview" in index:
    print("index.js : Déjà installé")
else:
    reps = [
        (
            'import { handleElevenVoices } from "./elevenlabs.js";',
            'import { handleElevenVoices, handleElevenPreview } from "./elevenlabs.js";',
        ),
        (
            '      if (route === "GET /api/eleven/voices") {',
            '      if (route.startsWith("GET /api/eleven/preview?")) {\n'
            '        if (!currentUser(req)) return send(res, 401, { error: "Connecte-toi pour utiliser les voix." });\n'
            "        return await handleElevenPreview(req, res);\n"
            "      }\n\n"
            '      if (route === "GET /api/eleven/voices") {',
        ),
    ]
    for old, new in reps:
        if new_index.count(old) != 1:
            errors.append("index.js : texte introuvable → " + old.strip()[:70])
        else:
            new_index = new_index.replace(old, new, 1)

# 3. Galerie : le bouton Écouter passe par le serveur
if "/api/eleven/preview" in gallery:
    print("ElevenGallery.tsx : Déjà installé")
else:
    reps = [
        ("          disabled={!voice.preview}\n", ""),
        (
            "onPlay(key, voice.preview))}",
            'onPlay(key, "/api/eleven/preview?id=" + voice.id))}',
        ),
        (
            '{isPlaying ? "■ Stop" : voice.preview ? "▶ Écouter" : "Pas d\'extrait"}',
            '{isPlaying ? "■ Stop" : "▶ Écouter"}',
        ),
    ]
    for old, new in reps:
        if new_gallery.count(old) != 1:
            errors.append("ElevenGallery.tsx : texte introuvable → " + old.strip()[:70])
        else:
            new_gallery = new_gallery.replace(old, new, 1)

if errors:
    print("ERREUR, rien n'a été modifié :")
    for e in errors:
        print("  -", e)
    sys.exit(1)

for p, old, new, name in [(ELEVEN, eleven, new_eleven, "elevenlabs.js"), (INDEX, index, new_index, "index.js"), (GALLERY, gallery, new_gallery, "ElevenGallery.tsx")]:
    if new != old:
        write(p, new)
        print(name + " : OK")