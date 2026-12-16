import os
p = os.path.expanduser("~/viral/src/components/steps/ScenesStep.tsx")
s = open(p, encoding="utf-8").read()
changes = [
    # 1. Onglets : « Désactivée » passe sous le titre, dans une petite pastille
    ('''              <span style={{ opacity: off ? 0.55 : 1 }}>{t.title}</span>
              {off && <small style={{ marginLeft: "auto", color: "#8a8da5", fontSize: 11 }}>désactivée</small>}''',
     '''              <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 3, minWidth: 0, textAlign: "left" }}>
                <span style={{ opacity: off ? 0.6 : 1 }}>{t.title}</span>
                {off && <small style={offTag}>Désactivée</small>}
              </span>'''),
    # 2. Carte « Pas de scène » : une vraie image animée, alignée avec les autres cartes
    ('''              <button style={{ ...styleCard, ...(!plan[current.key].on ? cardOnGreen : {}), justifyContent: "center", alignItems: "center", minHeight: 160 }} aria-pressed={!plan[current.key].on} onClick={() => setScene(current.key, { on: false })}>
                <span style={{ fontSize: 28, color: "#a5a8c0" }}>—</span>
                <span style={{ color: "#d8dbf0", fontSize: 13 }}>Continuer sans cette scène</span>
                <span style={{ ...styleLabel, position: "static", marginTop: 8 }}>Pas de scène {current.title}</span>
              </button>''',
     '''              <button style={{ ...styleCard, ...(!plan[current.key].on ? cardOnGreen : {}) }} aria-pressed={!plan[current.key].on} onClick={() => setScene(current.key, { on: false })}>
                <NoScene vertical={vertical} />
                <span style={styleLabel}>Pas de scène {current.title}</span>
                <small style={{ ...small, padding: "0 12px 12px" }}>Continuer sans cette scène : on passe directement à la suite.</small>
              </button>'''),
    # 3. Animations de l'image « Pas de scène »
    ('''@keyframes sc-fade { from { opacity: 1 } to { opacity: 0 } }
''',
     '''@keyframes sc-fade { from { opacity: 1 } to { opacity: 0 } }
@keyframes sc-film { from { transform: translateX(0) } to { transform: translateX(-28px) } }
@keyframes sc-skip { 0%, 100% { transform: scale(1) } 50% { transform: scale(1.12) } }
@keyframes sc-ring { from { transform: scale(1); opacity: 0.6 } to { transform: scale(1.8); opacity: 0 } }
'''),
    # 4. Le dessin animé : une pellicule qui défile et un bouton « passer »
    ('''function Chips({''',
     '''function NoScene({ vertical }: { vertical: boolean }) {
  const center: CSSProperties = { transformBox: "fill-box", transformOrigin: "center" };
  return (
    <span style={{ ...previewFrame, aspectRatio: vertical ? "16 / 11" : "16 / 9", background: "radial-gradient(circle at 50% 50%, #1b2142, #05060c 75%)" }}>
      <svg viewBox="0 0 160 110" preserveAspectRatio="xMidYMid slice" style={{ width: "100%", height: "100%" }} aria-hidden="true">
        <g style={{ animation: "sc-film 1.4s linear infinite" }}>
          <rect x="-40" y="31" width="270" height="48" fill="#0a0d1b" stroke="#ffffff1f" />
          {Array.from({ length: 10 }, (_, i) => (
            <g key={i} opacity={0.9}>
              <rect x={-36 + i * 28} y="35" width="6" height="4" rx="1" fill="#ffffff3a" />
              <rect x={-36 + i * 28} y="71" width="6" height="4" rx="1" fill="#ffffff3a" />
              <rect x={-38 + i * 28} y="43" width="24" height="24" rx="2" fill="#ffffff10" stroke="#ffffff18" />
            </g>
          ))}
        </g>
        <circle cx="80" cy="55" r="20" fill="none" stroke="#35d6b0" strokeWidth="2" style={{ ...center, animation: "sc-ring 1.4s ease-out infinite" }} />
        <g style={{ ...center, animation: "sc-skip 1.4s ease-in-out infinite" }}>
          <circle cx="80" cy="55" r="20" fill="#35d6b0" />
          <path d="M70 46 L80 55 L70 64 Z M79 46 L89 55 L79 64 Z" fill="#0b0d18" />
          <rect x="89" y="46" width="3.5" height="18" rx="1" fill="#0b0d18" />
        </g>
      </svg>
    </span>
  );
}

function Chips({'''),
    # 5. Style de la pastille « Désactivée »
    ('''const tabNum: CSSProperties = {''',
     '''const offTag: CSSProperties = {
  padding: "1px 7px", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)",
  borderRadius: 999, color: "#8a8da5", fontSize: 10, fontWeight: 600, whiteSpace: "nowrap",
};
const tabNum: CSSProperties = {'''),
]
if "function NoScene(" in s:
    print("Déjà installé, rien à faire.")
else:
    missing = [i + 1 for i, (old, _) in enumerate(changes) if s.count(old) != 1]
    if missing:
        print("ERREUR : code attendu introuvable (morceaux", missing, "). Rien n'a été modifié.")
    else:
        for old, new in changes:
            s = s.replace(old, new)
        open(p, "w", encoding="utf-8").write(s)
        print("OK : onglets et carte « Pas de scène » arrangés.")