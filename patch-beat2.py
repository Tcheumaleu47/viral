import os
home = os.path.expanduser("~/viral/")
files = {
    "serveur": home + "server/story.js",
    "apercu": home + "src/components/steps/VideoPreview.tsx",
    "scenes": home + "src/components/steps/ScenesStep.tsx",
    "recap": home + "src/components/steps/MontageRecap.tsx",
}
changes = {
    "serveur": [
        # 1. Le beat est trouvé AVANT de découper : chaque durée devient un nombre de temps
        ('''  const cut = (seconds, length, motions) => {
    for (let t = 0, m = 0; t < seconds - 0.05; t += length, m++) {''',
         '''  // Beat de la musique : chaque durée devient un nombre entier de temps (1, 2, 4…) pour un rythme régulier
  const found = p.beatSync && settings.music ? await musicBeats(settings.music, safeInput(settings.music)).catch(() => null) : null;
  const beat = found && found.beats.length > 4 ? found : null;
  const fit = (s) => (beat ? beat.period * Math.max(1, 2 ** Math.round(Math.log2(s / beat.period))) : s);
  const fitScene = (s) => (beat ? beat.period * Math.max(1, Math.round(s / beat.period)) : s);
  const cut = (seconds, size, motions) => {
    const length = fit(size);
    for (let t = 0, m = 0; t < seconds - 0.05; t += length, m++) {'''),
        ('''    const seconds = Math.min(scene.seconds, Math.max(0, total - used - 1));''',
         '''    const seconds = Math.min(fitScene(scene.seconds), Math.max(0, total - used - 1));'''),
        ('''        const seconds = Math.min(0.7 * speed, remain - t);''', '''        const seconds = Math.min(fit(0.7 * speed), remain - t);'''),
        ('''        const seconds = Math.min(0.5 * speed, remain - t);''', '''        const seconds = Math.min(fit(0.5 * speed), remain - t);'''),
        # 2. Puis chaque coupe est posée exactement sur un temps
        ('''  if (p.beatSync && settings.music) {
    const beat = await musicBeats(settings.music, safeInput(settings.music)).catch(() => null);
    if (beat && beat.beats.length > 4) shots.splice(0, shots.length, ...snapToBeats(shots, beat, total));
  }''',
         '''  if (beat) shots.splice(0, shots.length, ...snapToBeats(shots, beat, total));'''),
    ],
    "apercu": [
        ('''function buildShots(plan: ScenePlan, n: number, total: number, imageSeconds: number): Shot[] {''',
         '''function buildShots(plan: ScenePlan, n: number, total: number, imageSeconds: number, period = 0): Shot[] {
  // Avec un beat, chaque durée devient un nombre de temps (même calcul que le serveur)
  const fit = (s: number) => (period ? period * Math.max(1, 2 ** Math.round(Math.log2(s / period))) : s);
  const fitScene = (s: number) => (period ? period * Math.max(1, Math.round(s / period)) : s);'''),
        ('''  const cut = (seconds: number, length: number, motions: string[], scene: SceneName) => {
    for (let t = 0, m = 0; t < seconds - 0.05; t += length, m++) push(next(), Math.min(length, seconds - t), motions[m % motions.length], scene);''',
         '''  const cut = (seconds: number, size: number, motions: string[], scene: SceneName) => {
    const length = fit(size);
    for (let t = 0, m = 0; t < seconds - 0.05; t += length, m++) push(next(), Math.min(length, seconds - t), motions[m % motions.length], scene);'''),
        ('''    const seconds = Math.min(scene.seconds, Math.max(0, total - used - 1));''',
         '''    const seconds = Math.min(fitScene(scene.seconds), Math.max(0, total - used - 1));'''),
        ('''        const seconds = Math.min(0.7 * speed, remain - t);''', '''        const seconds = Math.min(fit(0.7 * speed), remain - t);'''),
        ('''        const seconds = Math.min(0.5 * speed, remain - t);''', '''        const seconds = Math.min(fit(0.5 * speed), remain - t);'''),
        ('''    const raw = buildShots(plan, slots.length, total, imageSeconds);''',
         '''    const synced = plan.beatSync && beat && beat.beats.length > 4 ? beat : null;
    const raw = buildShots(plan, slots.length, total, imageSeconds, synced ? synced.period : 0);'''),
    ],
    # 3. Nouveaux noms pour les styles 2.0
    "scenes": [
        ('''{ id: "cinematic2", label: "Cinématique 2.0",''', '''{ id: "cinematic2", label: "Épique",'''),
        ('''{ id: "rhythm2", label: "Rythmé 2.0",''', '''{ id: "rhythm2", label: "Impact",'''),
        ('''{ id: "fixed2", label: "Fixe 2.0",''', '''{ id: "fixed2", label: "Pulse",'''),
    ],
    "recap": [
        ('''cinematic2: "Cinématique 2.0", rhythm2: "Rythmé 2.0", fixed2: "Fixe 2.0"''', '''cinematic2: "Épique", rhythm2: "Impact", fixed2: "Pulse"'''),
    ],
}
texts = {k: open(v, encoding="utf-8").read() for k, v in files.items()}
if "fitScene" in texts["serveur"] and "fitScene" in texts["apercu"]:
    print("Déjà installé, rien à faire.")
else:
    missing = [f"{k} {i + 1}" for k, lst in changes.items() for i, (o, _) in enumerate(lst) if texts[k].count(o) != 1]
    if missing:
        print("ERREUR : code attendu introuvable :", ", ".join(missing), ". Rien n'a été modifié.")
    else:
        for k, lst in changes.items():
            for o, n in lst:
                texts[k] = texts[k].replace(o, n)
            open(files[k], "w", encoding="utf-8").write(texts[k])
        print("OK : coupes régulières sur le beat + nouveaux noms (Épique, Impact, Pulse).")