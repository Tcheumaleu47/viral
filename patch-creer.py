#!/usr/bin/env python3
# « Créer une vidéo » ramène toujours au choix du type de projet (Texte → Vidéo, Récit en images…),
# avec un bandeau pour reprendre le projet en cours ou en commencer un nouveau
import os, sys

ROOT = os.path.expanduser("~/viral")
P = {
    "app": os.path.join(ROOT, "src/App.tsx"),
    "flow": os.path.join(ROOT, "src/components/CreateFlow.tsx"),
    "css": os.path.join(ROOT, "src/components/CreateFlow.css"),
}
MARK = {"app": "createKey", "flow": "resumeStage", "css": ".resume-banner"}


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


CSS = """
/* ---------- Projet en cours (page de choix du type) ---------- */
.resume-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin: 0 auto 18px;
  max-width: 980px;
  padding: 14px 18px;
  border-radius: 16px;
  border: 1px solid rgba(53, 214, 176, 0.45);
  background: linear-gradient(135deg, rgba(53, 214, 176, 0.12), rgba(124, 92, 245, 0.1));
  animation: resume-in 0.35s ease both;
}
.resume-banner > div { flex: 1; min-width: 220px; display: flex; flex-direction: column; gap: 3px; }
.resume-banner strong { color: #fff; font-size: 15px; }
.resume-banner span { color: #b9bcd2; font-size: 13px; }
.resume-banner button {
  width: auto;
  margin: 0;
  padding: 9px 15px;
  border-radius: 12px;
  font-weight: 800;
  font-size: 14px;
  cursor: pointer;
}
.resume-banner .resume-go { border: 0; background: linear-gradient(135deg, #7c5cf5, #35d6b0); color: #fff; }
.resume-banner .resume-new { border: 1px solid rgba(255, 255, 255, 0.16); background: rgba(255, 255, 255, 0.04); color: #e6e8f5; }
@keyframes resume-in { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
"""

EDITS = {
    "app": [
        (
            "  function goTo(page: Page) {\n    setActivePage(page);",
            "  // Chaque clic sur « Créer une vidéo » ramène au choix du type de projet\n"
            "  const [createKey, setCreateKey] = useState(0);\n\n"
            "  function goTo(page: Page) {\n"
            '    if (page === "Studio") setCreateKey((k) => k + 1);\n'
            "    setActivePage(page);",
        ),
        (
            '  function openProject(project: Project) {\n    setProjectToLoad(project);\n    goTo("Studio");\n  }',
            "  function openProject(project: Project) {\n"
            "    setProjectToLoad(project);\n"
            "    // Ouvrir un projet de « Mes vidéos » : on va directement dedans (pas au choix du type)\n"
            '    setActivePage("Studio");\n'
            "    setMenuOpen(false);\n"
            "    window.scrollTo({ top: 0 });\n"
            "  }",
        ),
        ("            onLoaded={handleLoaded}\n            onSave={saveProject}\n          />", "            onLoaded={handleLoaded}\n            onSave={saveProject}\n            createKey={createKey}\n          />"),
    ],
    "flow": [
        ("  onSave: (draft: ProjectDraft) => void;\n}", "  onSave: (draft: ProjectDraft) => void;\n  createKey?: number; // change à chaque clic sur « Créer une vidéo »\n}"),
        (
            "function CreateFlow({ userId, active, projectToLoad, onLoaded, onSave }: CreateFlowProps) {",
            "function CreateFlow({ userId, active, projectToLoad, onLoaded, onSave, createKey }: CreateFlowProps) {",
        ),
        (
            "  const projectIdRef = useRef<string | undefined>(undefined);",
            "  const projectIdRef = useRef<string | undefined>(undefined);\n\n"
            "  // « Créer une vidéo » : retour au choix du type de projet, le projet en cours est gardé\n"
            "  const [resumeStage, setResumeStage] = useState<Stage | null>(null);\n"
            "  const stageRef = useRef(stage);\n"
            "  stageRef.current = stage;\n"
            "  const lastCreate = useRef(createKey);\n"
            "  useEffect(() => {\n"
            "    if (createKey === undefined || createKey === lastCreate.current) return;\n"
            "    lastCreate.current = createKey;\n"
            "    setStoryOpen(false);\n"
            "    setReview(false);\n"
            '    if (stageRef.current !== "type") setResumeStage(stageRef.current);\n'
            '    setStage("type");\n'
            "    window.scrollTo({ top: 0 });\n"
            "  }, [createKey]);",
        ),
        ('    setStage("type");\n    setReached(0);', '    setStage("type");\n    setResumeStage(null);\n    setReached(0);'),
        (
            '      {stage === "type" && <TypeStep onChoose={() => goTo("format")} onStory={openStory} />}',
            '      {stage === "type" && resumeStage && (script.trim() || title.trim() || media.length > 0) && (\n'
            '        <div className="resume-banner">\n'
            "          <div>\n"
            "            <strong>⏯ Tu as un projet en cours</strong>\n"
            "            <span>\n"
            '              « {title.trim() || script.trim().slice(0, 45) || "Sans titre"} » · arrêté à l\'étape {STEPS.find((s) => s.stage === resumeStage)?.label}\n'
            "            </span>\n"
            "          </div>\n"
            '          <button className="resume-go" onClick={() => { const back = resumeStage; setResumeStage(null); goTo(back); }}>\n'
            "            Reprendre →\n"
            "          </button>\n"
            '          <button className="resume-new" onClick={handleRestart}>\n'
            "            ↺ Nouveau projet\n"
            "          </button>\n"
            "        </div>\n"
            "      )}\n\n"
            '      {stage === "type" && <TypeStep onChoose={() => { setResumeStage(null); goTo("format"); }} onStory={openStory} />}',
        ),
    ],
}

errors, out = [], {}
for key, edits in EDITS.items():
    text = read(P[key])
    if MARK[key] in text:
        print(os.path.basename(P[key]) + " : Déjà installé")
        continue
    for old, new in edits:
        if text.count(old) != 1:
            errors.append(os.path.basename(P[key]) + " : texte introuvable → " + old.strip().splitlines()[0][:70])
        else:
            text = text.replace(old, new, 1)
    out[key] = text

css = read(P["css"])
if MARK["css"] in css:
    print("CreateFlow.css : Déjà installé")
else:
    out["css"] = css.rstrip() + "\n" + CSS

if errors:
    print("ERREUR, rien n'a été modifié :")
    for e in errors:
        print("  -", e)
    sys.exit(1)

for key, text in out.items():
    with open(P[key], "w", encoding="utf-8") as f:
        f.write(text)
    print(os.path.basename(P[key]) + " : OK")