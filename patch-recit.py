import os
p = os.path.expanduser("~/viral/server/story.js")
s = open(p, encoding="utf-8").read()
changes = [
    ('''    subtitleStyle: pick(input.subtitleStyle, ["classic", "capcut", "karaoke", "word"]),''',
     '''    // Seul Texte → Vidéo envoie subtitleAnim : Récit en images garde ses sous-titres d'origine
    subtitleStyle: input.subtitleAnim ? pick(input.subtitleStyle, ["classic", "capcut", "karaoke", "word"]) : "classic",'''),
    ('''    subtitleAnim: pick(input.subtitleAnim, ["pop", "fade", "slide", "bounce", "none"]),''',
     '''    subtitleAnim: pick(input.subtitleAnim, ["origin", "pop", "fade", "slide", "bounce", "none"]),'''),
    (r'''  if (anim === "fade") return `${at}\\fad(250,0)`;''',
     r'''  if (anim === "origin") return `${at}\\fad(220,60)`; // apparition d'origine (Récit en images)
  if (anim === "fade") return `${at}\\fad(250,0)`;'''),
]
if '"origin"' in s:
    print("Déjà corrigé, rien à faire.")
else:
    missing = [i + 1 for i, (old, _) in enumerate(changes) if s.count(old) != 1]
    if missing:
        print("ERREUR : code attendu introuvable (morceaux", missing, "). Rien n'a été modifié.")
    else:
        for old, new in changes:
            s = s.replace(old, new)
        open(p, "w", encoding="utf-8").write(s)
        print("OK : Récit en images retrouve ses sous-titres d'origine.")