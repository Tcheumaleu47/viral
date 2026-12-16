import os
home = os.path.expanduser("~/viral/")
files = {
    "serveur": home + "server/story.js",
    "scenes": home + "src/components/steps/ScenesStep.tsx",
    "apercu": home + "src/components/steps/VideoPreview.tsx",
}
changes = {
    "serveur": [
        ('''import { synthesizeVoice, VOICES } from "./localTts.js";''',
         '''import { synthesizeVoice, VOICES } from "./localTts.js";
import { musicBeats, snapToBeats } from "./beats.js";'''),
        ('''    outro: Boolean(p.outro),''',
         '''    outro: Boolean(p.outro),
    beatSync: Boolean(p.beatSync),'''),
        ('''  // Chaque plan devient un petit clip ; les durées sont comptées en images pour ne rien décaler''',
         '''  // Images calées sur le beat de la musique (la musique commence avec la vidéo et boucle)
  if (p.beatSync && settings.music) {
    const beat = await musicBeats(settings.music, safeInput(settings.music)).catch(() => null);
    if (beat && beat.beats.length > 4) shots.splice(0, shots.length, ...snapToBeats(shots, beat, total));
  }

  // Chaque plan devient un petit clip ; les durées sont comptées en images pour ne rien décaler'''),
    ],
    "scenes": [
        ('''  start: number; // image qui ouvre la vidéo''',
         '''  start: number; // image qui ouvre la vidéo
  beatSync: boolean; // coupes calées sur le beat de la musique'''),
        ('''  hookText: "",
  start: 0,
};''',
         '''  hookText: "",
  start: 0,
  beatSync: true,
};'''),
        ('''            <Toggle checked={plan.outro} onChange={(v) => set("outro", v)} label="🌑 Fondu au noir à la fin" />''',
         '''            <Toggle checked={plan.outro} onChange={(v) => set("outro", v)} label="🌑 Fondu au noir à la fin" />
            <Toggle checked={plan.beatSync} onChange={(v) => set("beatSync", v)} label="🥁 Changer d'image sur le beat de la musique" />'''),
    ],
    "apercu": [
        ('''import type { ScenePlan } from "./ScenesStep";''',
         '''import type { ScenePlan } from "./ScenesStep";
import { analyzeMusic, snapToBeats } from "./beats";
import type { Beat } from "./beats";'''),
        ('''  // La voix est refaite seulement si le texte, la voix ou la vitesse changent''',
         '''  const [beat, setBeat] = useState<Beat | null>(null);

  // La voix est refaite seulement si le texte, la voix ou la vitesse changent'''),
        ('''  const shots = useMemo(() => (slots.length ? buildShots(plan, slots.length, total, imageSeconds) : []), [plan, slots.length, total, imageSeconds]);''',
         '''  const shots = useMemo(() => {
    if (!slots.length) return [];
    const raw = buildShots(plan, slots.length, total, imageSeconds);
    if (!plan.beatSync || !beat || beat.beats.length <= 4) return raw;
    // Coupes recalées sur le beat (même calcul que le serveur)
    let at = 0;
    return snapToBeats(raw.map((s) => ({ ...s, seconds: s.end - s.start })), beat, total).map((s) => {
      const shot = { ...s, start: at, end: at + s.seconds };
      at += s.seconds;
      return shot;
    });
  }, [plan, slots.length, total, imageSeconds, beat]);'''),
        ('''  useEffect(() => () => { if (voiceUrl) URL.revokeObjectURL(voiceUrl); }, [voiceUrl]);''',
         '''  useEffect(() => () => { if (voiceUrl) URL.revokeObjectURL(voiceUrl); }, [voiceUrl]);

  // Beat de la musique, pour couper les images comme dans la vraie vidéo
  useEffect(() => {
    setBeat(null);
    if (!musicUrl || !plan.beatSync) return;
    let cancelled = false;
    analyzeMusic(musicUrl).then((found) => {
      if (!cancelled) setBeat(found);
    });
    return () => {
      cancelled = true;
    };
  }, [musicUrl, plan.beatSync]);'''),
        ('''            <li>🎵 {musicUrl ? `Musique à ${audio.musicVolume} %` : "Sans musique"}</li>''',
         '''            <li>🎵 {musicUrl ? `Musique à ${audio.musicVolume} %` : "Sans musique"}</li>
            {plan.beatSync && musicUrl && <li>🥁 {beat ? `Tempo ${Math.round(beat.bpm)} BPM · images coupées sur le beat` : "Analyse du beat… (ou pas de beat dans ce son)"}</li>}'''),
    ],
}
needed = [home + "server/beats.js", home + "src/components/steps/beats.ts"]
texts = {k: open(v, encoding="utf-8").read() for k, v in files.items()}
if "beatSync" in texts["serveur"] and "beatSync" in texts["scenes"] and "analyzeMusic" in texts["apercu"]:
    print("Déjà installé, rien à faire.")
elif any(not os.path.exists(f) for f in needed):
    print("ERREUR : crée d'abord server/beats.js et src/components/steps/beats.ts.")
else:
    missing = [f"{k} {i + 1}" for k, lst in changes.items() for i, (o, _) in enumerate(lst) if texts[k].count(o) != 1]
    if missing:
        print("ERREUR : code attendu introuvable :", ", ".join(missing), ". Rien n'a été modifié.")
    else:
        for k, lst in changes.items():
            for o, n in lst:
                texts[k] = texts[k].replace(o, n)
            open(files[k], "w", encoding="utf-8").write(texts[k])
        print("OK : images calées sur le beat (serveur, scènes et aperçu).")