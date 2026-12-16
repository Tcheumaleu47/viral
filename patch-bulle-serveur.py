import os
p = os.path.expanduser("~/viral/server/story.js")
s = open(p, encoding="utf-8").read()
changes = [
    # 1. Nouveaux réglages : bulle et nouvelles animations (Texte → Vidéo seulement)
    ('''    subtitleAnim: pick(input.subtitleAnim, ["origin", "pop", "fade", "slide", "bounce", "none"]),''',
     '''    subtitleAnim: pick(input.subtitleAnim, ["origin", "pop", "fade", "slide", "bounce", "shake", "zoom", "none"]),
    subtitleBox: Boolean(input.subtitleAnim && input.subtitleBox),
    boxColor: pick(input.boxColor, ["#333333", "#000000", "#ffffff", "#ffd400", "#35d6b0", "#ff5c8a", "#7c6cff", "#ff7a3d", "#4dabff"]),
    boxOpacity: num(input.boxOpacity, 10, 100, 60),'''),
    # 2. Style des sous-titres : bulle (rectangle) ou contour classique
    (r'''&H60000000,&H80000000,0,0,0,0,100,100,0,0,1,2,2,5,''',
     r'''${boxStyle(settings, sub)},'''),
    # 3. Pas de gros contour par-dessus la bulle
    ('''      const bold = style === "karaoke" ? "" : "\\\\b1\\\\bord5";''',
     '''      const bold = style === "karaoke" ? "" : settings.subtitleBox ? "\\\\b1" : "\\\\b1\\\\bord5";'''),
    # 4. Nouvelles animations
    (r'''  if (anim === "fade") return `${at}\\fad(250,0)`;''',
     r'''  if (anim === "fade") return `${at}\\fad(250,0)`;
  if (anim === "shake") return `${at}\\t(0,60,\\frz5)\\t(60,120,\\frz-5)\\t(120,180,\\frz3)\\t(180,240,\\frz0)`;
  if (anim === "zoom") return `${at}\\alpha&HFF&\\fscx165\\fscy165\\t(0,200,\\alpha&H00&\\fscx100\\fscy100)`;'''),
    # 5. Outil : rectangle derrière le texte
    ('''// Façon dont chaque groupe de mots apparaît à l'écran''',
     r'''// Bulle derrière le texte (BorderStyle 3 = rectangle) ou contour noir d'origine
function boxStyle(settings, sub) {
  if (!settings.subtitleBox) return "&H60000000,&H80000000,0,0,0,0,100,100,0,0,1,2,2,5";
  const alpha = Math.round(255 - (settings.boxOpacity * 255) / 100).toString(16).padStart(2, "0").toUpperCase();
  const color = assColor(settings.boxColor).slice(2, -1);
  return `&H${alpha}${color},&H${alpha}${color},0,0,0,0,100,100,0,0,3,${Math.round(sub * 0.28)},0,5`;
}

// Façon dont chaque groupe de mots apparaît à l'écran'''),
]
if "function boxStyle(" in s:
    print("Déjà installé, rien à faire.")
elif '"origin"' not in s:
    print("ERREUR : installe d'abord patch-recit.py.")
else:
    missing = [i + 1 for i, (old, _) in enumerate(changes) if s.count(old) != 1]
    if missing:
        print("ERREUR : code attendu introuvable (morceaux", missing, "). Rien n'a été modifié.")
    else:
        for old, new in changes:
            s = s.replace(old, new)
        open(p, "w", encoding="utf-8").write(s)
        print("OK : bulle et nouvelles animations installées.")
