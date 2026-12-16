import os
p = os.path.expanduser("~/viral/server/story.js")
s = open(p, encoding="utf-8").read()
changes = [
    # 1. Le texte reçoit la mise en forme des mots (Texte → Vidéo seulement)
    ('''    script: String(input.script || "").trim().slice(0, 12_000),''',
     '''    script: markWords(String(input.script || "").trim().slice(0, 12_000), input.subtitleAnim ? input.wordMarks : null),'''),
    # 2. La voix ne lit pas les marques invisibles
    ('''    await synthesizeVoice(sentence, settings.voice, settings.speed, mp3);''',
     '''    await synthesizeVoice(sentence.replace(MARKS, ""), settings.voice, settings.speed, mp3);'''),
    # 3. Style classique
    ('''        event(start, c.end, "Caption", `{${enter}}${text}`);''',
     '''        event(start, c.end, "Caption", `{${enter}}${formatWords(text.split(" "), 0)}`);'''),
    # 4. Mot par mot
    (r'''        event(start, c.end, "Caption", `{${enter}${bold}\\fs${Math.round(sub * 1.25)}}${text}`);''',
     r'''        event(start, c.end, "Caption", `{${enter}${bold}\\fs${Math.round(sub * 1.25)}}${formatWords([text], 1)}`);'''),
    # 5. CapCut et karaoké : apparition du groupe
    ('''      if (lead) event(start, start + lead, "Caption", `{${enter}${bold}}${text}`);''',
     '''      const base = bold ? 1 : 0;
      if (lead) event(start, start + lead, "Caption", `{${enter}${bold}}${formatWords(text.split(" "), base)}`);'''),
    # 6. CapCut et karaoké : mot actif
    (r'''        const line = words
          .map((w, j) => (j === i ? `{\\c${assColor(settings.highlightColor)}${zoom}}${w}{\\c${assColor(settings.subtitleColor)}\\fscx100\\fscy100}` : w))
          .join(" ");''',
     r'''        const line = formatWords(words, base, (w, j) =>
          j === i ? `{\\c${assColor(settings.highlightColor)}${zoom}}${w}{\\c${assColor(settings.subtitleColor)}\\fscx100\\fscy100}` : w
        );'''),
    # 7. Outils
    ('''// #rrggbb vers la couleur ASS &HBBGGRR&''',
     r'''// Mise en forme des mots : une marque invisible devant le mot (1 gras, 2 italique, 4 souligné, 8 barré, 16 retour à la ligne)
const MARKS = /[\uE000-\uE01F]/g;

function markWords(script, marks) {
  if (!Array.isArray(marks) || marks.length === 0) return script;
  let i = 0;
  return script.replace(/\S+/g, (word) => {
    const flags = i < 5000 ? Math.trunc(Number(marks[i]) || 0) & 31 : 0;
    i++;
    return flags ? String.fromCharCode(0xe000 + flags) + word : word;
  });
}

function formatWords(words, baseBold, wrap = (w) => w) {
  let out = "";
  words.forEach((raw, j) => {
    const flags = raw.charCodeAt(0) - 0xe000;
    const marked = flags > 0 && flags < 32;
    let tagged = wrap(marked ? raw.slice(1) : raw, j);
    if (marked && flags & 15) {
      const on = (flags & 1 ? "\\b1" : "") + (flags & 2 ? "\\i1" : "") + (flags & 4 ? "\\u1" : "") + (flags & 8 ? "\\s1" : "");
      const off = (flags & 1 ? `\\b${baseBold}` : "") + (flags & 2 ? "\\i0" : "") + (flags & 4 ? "\\u0" : "") + (flags & 8 ? "\\s0" : "");
      tagged = `{${on}}${tagged}{${off}}`;
    }
    out += tagged;
    if (j < words.length - 1) out += marked && flags & 16 ? "\\N" : " ";
  });
  return out;
}

// #rrggbb vers la couleur ASS &HBBGGRR&'''),
]
if "function markWords(" in s:
    print("Déjà installé, rien à faire.")
elif "function boxStyle(" not in s:
    print("ERREUR : installe d'abord patch-bulle-serveur.py.")
else:
    missing = [i + 1 for i, (old, _) in enumerate(changes) if s.count(old) != 1]
    if missing:
        print("ERREUR : code attendu introuvable (morceaux", missing, "). Rien n'a été modifié.")
    else:
        for old, new in changes:
            s = s.replace(old, new)
        open(p, "w", encoding="utf-8").write(s)
        print("OK : mise en forme des mots installée.")