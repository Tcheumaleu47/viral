import os
p = os.path.expanduser("~/viral/server/story.js")
s = open(p, encoding="utf-8").read()
changes = [
    # 1. Vidéo principale : mêmes rythmes que le modèle
    ('''  if (p.main === "cinematic") cut(remain, Math.min(7, Math.max(3, remain / n)) * speed, ["zoomin", "panright", "zoomout", "panleft"]);
  else if (p.main === "rhythm") cut(remain, 1.6 * speed, ["zoomin", "zoomout", "punch"]);
  else cut(remain, settings.imageSeconds, ["none"]);''',
     '''  if (p.main === "cinematic") {
    // Cinématique : un plan de 2,5 s par image, la caméra recule doucement
    cut(remain, 2.5 * speed, ["zoomout"]);
  } else if (p.main === "rhythm") {
    // Rythmé : coupe toutes les 0,7 s, deux cadrages différents de la même image
    const framings = [["wideL", "tightR"], ["wideR", "tightL"], ["wide", "tightC"]];
    for (let t = 0, m = 0; t < remain - 0.05; m++) {
      const image = nextImage();
      for (const motion of framings[m % framings.length]) {
        if (t >= remain - 0.05) break;
        const seconds = Math.min(0.7 * speed, remain - t);
        shots.push({ image, seconds, motion });
        t += seconds;
      }
    }
  } else {
    // Fixe : 1,5 s par image, aucun mouvement
    cut(remain, 1.5, ["none"]);
  }'''),
    # 2. Les cadrages fixes du style Rythmé
    ('''    none: `z=1:${center}`,''',
     '''    none: `z=1:${center}`,
    wide: `z=1.05:${center}`,
    wideL: `z=1.25:x=0:y='ih/2-(ih/zoom/2)'`,
    wideR: `z=1.25:x='iw-iw/zoom':y='ih/2-(ih/zoom/2)'`,
    tightC: `z=1.6:${center}`,
    tightL: `z=1.6:x='(iw-iw/zoom)*0.2':y='ih/2-(ih/zoom/2)'`,
    tightR: `z=1.6:x='(iw-iw/zoom)*0.8':y='ih/2-(ih/zoom/2)'`,'''),
]
if "tightC:" in s:
    print("Déjà installé, rien à faire.")
elif "function planClips(" not in s:
    print("ERREUR : installe d'abord patch-scenes-serveur.py.")
else:
    missing = [i + 1 for i, (old, _) in enumerate(changes) if s.count(old) != 1]
    if missing:
        print("ERREUR : code attendu introuvable (morceaux", missing, "). Rien n'a été modifié.")
    else:
        for old, new in changes:
            s = s.replace(old, new)
        open(p, "w", encoding="utf-8").write(s)
        print("OK : rythmes Cinématique, Rythmé et Fixe installés.")