import os
p = os.path.expanduser("~/viral/server/story.js")
s = open(p, encoding="utf-8").read()
old = r'''    for (const c of captions) {
      const start = settings.title ? Math.max(c.start, introEnd) : c.start; // pas par-dessus le titre
      if (c.end - start < 0.15) continue;
      const text = assText(settings.uppercase ? c.text.toLocaleUpperCase("fr-FR") : c.text);
      event(start, c.end, "Caption", `{\\an5\\pos(${W / 2},${y})\\fad(220,60)}${text}`);
    }'''
new = r'''    const style = settings.subtitleStyle;
    const size = style === "word" ? 1 : style === "capcut" ? 3 : 99; // mots maximum à l'écran
    for (const c of style === "classic" ? captions : shortCaptions(captions, size)) {
      const start = settings.title ? Math.max(c.start, introEnd) : c.start; // pas par-dessus le titre
      if (c.end - start < 0.08) continue;
      const text = assText(settings.uppercase ? c.text.toLocaleUpperCase("fr-FR") : c.text);
      const pos = `\\an5\\pos(${W / 2},${y})`;
      if (style === "classic") {
        event(start, c.end, "Caption", `{${pos}\\fad(220,60)}${text}`);
        continue;
      }
      const bold = style === "karaoke" ? "" : "\\b1\\bord5";
      if (style === "word") {
        // Un gros mot à la fois qui « saute » à l'écran
        event(start, c.end, "Caption", `{${pos}${bold}\\fscx70\\fscy70\\t(0,90,\\fscx135\\fscy135)\\t(90,170,\\fscx125\\fscy125)}${text}`);
        continue;
      }
      // CapCut et karaoké : le mot prononcé passe en jaune (et grossit en CapCut)
      const words = text.split(" ");
      const weight = words.reduce((sum, w) => sum + w.length + 1, 0);
      let cursor = start;
      words.forEach((word, i) => {
        const end = i === words.length - 1 ? c.end : cursor + ((c.end - start) * (word.length + 1)) / weight;
        const zoom = style === "capcut" ? "\\fscx115\\fscy115" : "";
        const line = words
          .map((w, j) => (j === i ? `{\\c&H00D4FF&${zoom}}${w}{\\c&HFFFFFF&\\fscx100\\fscy100}` : w))
          .join(" ");
        event(cursor, end, "Caption", `{${pos}${bold}}${line}`);
        cursor = end;
      });
    }'''
helper = r'''// Style CapCut : coupe les sous-titres en petits groupes de mots
function shortCaptions(captions, size) {
  return captions.flatMap((c) => {
    const words = c.text.split(" ");
    if (words.length <= size) return [c];
    const groups = [];
    for (let i = 0; i < words.length; i += size) groups.push(words.slice(i, i + size).join(" "));
    let cursor = c.start;
    return groups.map((text) => {
      const end = cursor + ((c.end - c.start) * text.length) / c.text.length;
      const part = { text, start: cursor, end };
      cursor = end;
      return part;
    });
  });
}

function buildAss('''
if "shortCaptions" in s:
    print("Déjà installé, rien à faire.")
elif s.count(old) != 1 or s.count("function buildAss(") != 1:
    print("ERREUR : le code attendu n'a pas été trouvé. Rien n'a été modifié.")
else:
    s = s.replace(old, new).replace("function buildAss(", helper, 1)
    open(p, "w", encoding="utf-8").write(s)
    print("OK : sous-titres CapCut installés.")