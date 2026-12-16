import os
p = os.path.expanduser("~/viral/src/components/steps/ScenesStep.tsx")
s = open(p, encoding="utf-8").read()
changes = [
    ('''kind === "rhythm" ? 1600 : kind === "fixed" ? 2000 : 3000;''',
     '''kind === "rhythm" ? 700 : kind === "fixed" ? 1500 : kind === "cinematic" ? 2500 : 3000;'''),
    ('''setI((n) => (n + 1) % images.length)''', '''setI((n) => (n + 1) % (images.length * 2))'''),
    ('''    : kind === "slideshow" || kind === "rhythm" ? `sc-zoomin ${every}ms linear`''',
     '''    : kind === "slideshow" ? `sc-zoomin ${every}ms linear`'''),
    ('''    : kind === "cinematic" ? `sc-pan ${every}ms ease-in-out`''',
     '''    : kind === "cinematic" ? `sc-zoomout ${every}ms linear`'''),
    ('''  const image = images[i % Math.max(1, images.length)];''',
     '''  // Rythmé : deux cadrages différents de chaque image (large puis serré)
  const image = images[(kind === "rhythm" ? Math.floor(i / 2) : i) % Math.max(1, images.length)];
  const framing = kind === "rhythm" ? (i % 2 ? "scale(1.6) translateX(-8%)" : "scale(1.25) translateX(8%)") : undefined;'''),
    ('''objectFit: "cover", animation }}''', '''objectFit: "cover", animation, transform: framing }}'''),
    ('''@keyframes sc-pan {''', '''@keyframes sc-zoomout { from { transform: scale(1.12) } to { transform: scale(1) } }
@keyframes sc-pan {'''),
]
if "sc-zoomout" in s:
    print("Déjà installé, rien à faire.")
else:
    missing = [i + 1 for i, (old, _) in enumerate(changes) if s.count(old) != 1]
    if missing:
        print("ERREUR : code attendu introuvable (morceaux", missing, "). Rien n'a été modifié.")
    else:
        for old, new in changes:
            s = s.replace(old, new)
        open(p, "w", encoding="utf-8").write(s)
        print("OK : aperçus « Avec mes images » au nouveau rythme.")