import os
p = os.path.expanduser("~/viral/server/story.js")
s = open(p, encoding="utf-8").read()
FONTS = '["DejaVu Sans", "Liberation Sans", "Liberation Sans Narrow", "Noto Sans Display", "DejaVu Serif", "C059"]'
COLORS = '["#ffffff", "#ffd400", "#35d6b0", "#ff5c8a", "#7c6cff", "#ff7a3d", "#4dabff", "#000000"]'
changes = [
    # 1. Nouveaux réglages lus par le serveur
    ('''    subtitleStyle: pick(input.subtitleStyle, ["classic", "capcut", "karaoke", "word"]),
''', f'''    subtitleStyle: pick(input.subtitleStyle, ["classic", "capcut", "karaoke", "word"]),
    subtitleFont: pick(input.subtitleFont, {FONTS}),
    subtitleColor: pick(input.subtitleColor, {COLORS}),
    highlightColor: pick(input.highlightColor, ["#ffd400", ...{COLORS}]),
    subtitleAnim: pick(input.subtitleAnim, ["pop", "fade", "slide", "bounce", "none"]),
'''),
    # 2. Police et couleur du texte
    (r'''    `Style: Caption,DejaVu Sans,${sub},&H00FFFFFF,''',
     r'''    `Style: Caption,${settings.subtitleFont},${sub},&H00${assColor(settings.subtitleColor).slice(2, -1)},'''),
    # 3. Animation d'apparition (style classique)
    (r'''      const pos = `\\an5\\pos(${W / 2},${y})`;
      if (style === "classic") {
        event(start, c.end, "Caption", `{${pos}\\fad(220,60)}${text}`);
        continue;
      }''', r'''      const pos = `\\an5\\pos(${W / 2},${y})`;
      const enter = appear(settings.subtitleAnim, W / 2, y, H);
      if (style === "classic") {
        event(start, c.end, "Caption", `{${enter}}${text}`);
        continue;
      }'''),
    # 4. Animation d'apparition (mot par mot)
    (r'''        event(start, c.end, "Caption", `{${pos}${bold}\\fscx70\\fscy70\\t(0,90,\\fscx135\\fscy135)\\t(90,170,\\fscx125\\fscy125)}${text}`);''',
     r'''        event(start, c.end, "Caption", `{${enter}${bold}\\fs${Math.round(sub * 1.25)}}${text}`);'''),
    # 5. CapCut et karaoké : le groupe apparaît d'abord en entier avec l'animation
    ('''      // CapCut et karaoké : le mot prononcé passe en jaune (et grossit en CapCut)
''', r'''      // CapCut et karaoké : le groupe apparaît d'abord en entier avec l'animation choisie
      const lead = settings.subtitleAnim === "none" ? 0 : Math.min(0.2, (c.end - start) / 3);
      if (lead) event(start, start + lead, "Caption", `{${enter}${bold}}${text}`);
      // puis le mot prononcé change de couleur (et grossit en CapCut)
'''),
    # 6. Couleur du mot actif, puis retour à la couleur du texte
    (r'''          .map((w, j) => (j === i ? `{\\c&H00D4FF&${zoom}}${w}{\\c&HFFFFFF&\\fscx100\\fscy100}` : w))''',
     r'''          .map((w, j) => (j === i ? `{\\c${assColor(settings.highlightColor)}${zoom}}${w}{\\c${assColor(settings.subtitleColor)}\\fscx100\\fscy100}` : w))'''),
    (r'''        event(cursor, end, "Caption", `{${pos}${bold}}${line}`);''',
     r'''        event(i === 0 ? start + lead : cursor, end, "Caption", `{${pos}${bold}}${line}`);'''),
    # 7. Outils : couleur ASS et animations
    ('''// Style CapCut : coupe les sous-titres en petits groupes de mots''',
     r'''// #rrggbb vers la couleur ASS &HBBGGRR&
const assColor = (hex) => `&H${hex.slice(5, 7)}${hex.slice(3, 5)}${hex.slice(1, 3)}&`.toUpperCase();

// Façon dont chaque groupe de mots apparaît à l'écran
function appear(anim, x, y, H) {
  const at = `\\an5\\pos(${x},${y})`;
  if (anim === "fade") return `${at}\\fad(250,0)`;
  if (anim === "slide") return `\\an5\\move(${x},${Math.round(y + H * 0.03)},${x},${y},0,180)\\fad(120,0)`;
  if (anim === "pop") return `${at}\\fscx55\\fscy55\\t(0,110,\\fscx110\\fscy110)\\t(110,190,\\fscx100\\fscy100)`;
  if (anim === "bounce") return `${at}\\t(0,90,\\fscx122\\fscy122)\\t(90,170,\\fscx92\\fscy92)\\t(170,240,\\fscx100\\fscy100)`;
  return at;
}

// Style CapCut : coupe les sous-titres en petits groupes de mots'''),
]
if "function appear(" in s:
    print("Déjà installé, rien à faire.")
elif "shortCaptions" not in s:
    print("ERREUR : installe d'abord les sous-titres CapCut (patch-capcut.py).")
else:
    missing = [i + 1 for i, (old, _) in enumerate(changes) if s.count(old) != 1]
    if missing:
        print("ERREUR : code attendu introuvable (morceaux", missing, "). Rien n'a été modifié.")
    else:
        for old, new in changes:
            s = s.replace(old, new)
        open(p, "w", encoding="utf-8").write(s)
        print("OK : police, couleurs et apparition installées dans le serveur.")