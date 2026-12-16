import os
p = os.path.expanduser("~/viral/src/components/steps/FormatStep.tsx")
s = open(p, encoding="utf-8").read()
changes = [
    ('''import type { Format } from "../../types";''',
     '''import { useState } from "react";
import type { Format } from "../../types";'''),
    ('''            <span className="wizard-format-shape wide" />''', '''            <FormatVideo src="youtube.mp4" wide />'''),
    ('''            <span className="wizard-format-shape tall" />''', '''            <FormatVideo src="tiktok.mp4" />'''),
    ('''              <small>Conseillé pour YouTube</small>''',
     '''              <small>Conseillé pour YouTube</small>
              <small style={{ color: "#a5a8c0" }}>Edit cinéma : fond flou, bandes noires, mouvements doux</small>'''),
    ('''              <small>Conseillé pour TikTok, Reels et Shorts</small>''',
     '''              <small>Conseillé pour TikTok, Reels et Shorts</small>
              <small style={{ color: "#a5a8c0" }}>Edit dynamique : coupes rapides, punch, flash</small>'''),
    ('''export default FormatStep;''',
     '''// Petit écran qui montre un exemple d'edit (vidéos créées par creer-formats.sh)
function FormatVideo({ src, wide }: { src: string; wide?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className={`wizard-format-shape ${wide ? "wide" : "tall"}`} />;
  return (
    <video
      src={`${import.meta.env.BASE_URL}formats/${src}`}
      autoPlay
      muted
      loop
      playsInline
      onError={() => setFailed(true)}
      style={{
        width: wide ? 240 : 112, aspectRatio: wide ? "16 / 9" : "9 / 16", flex: "none", objectFit: "cover", background: "#000",
        border: "3px solid #2a2f45", borderRadius: wide ? 12 : 16, boxShadow: "0 10px 26px rgba(0,0,0,0.5)",
      }}
    />
  );
}

export default FormatStep;'''),
]
if "function FormatVideo(" in s:
    print("Déjà installé, rien à faire.")
else:
    missing = [i + 1 for i, (old, _) in enumerate(changes) if s.count(old) != 1]
    if missing:
        print("ERREUR : code attendu introuvable (morceaux", missing, "). Rien n'a été modifié.")
    else:
        for old, new in changes:
            s = s.replace(old, new)
        open(p, "w", encoding="utf-8").write(s)
        print("OK : les deux écrans de l'étape Format montrent les edits TikTok et YouTube.")