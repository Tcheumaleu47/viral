#!/usr/bin/env python3
# Hook d'intro : nouveau design du champ « Texte du hook »
import os, sys

ROOT = os.path.expanduser("~/viral")
TSX = os.path.join(ROOT, "src/components/steps/IntroHook.tsx")
CSS = os.path.join(ROOT, "src/components/steps/introHook.css")

OLD = '''            <label className="ih-label">
              Texte du hook
              <input value={value.text} maxLength={60} placeholder={firstWords || "Ex : GHOST STORY"} onChange={(e) => set("text", e.target.value)} />
            </label>
            {!value.text.trim() && firstWords && <p className="ih-note">Vide = les premiers mots de ton texte (« {firstWords} »).</p>}
'''

NEW = '''            <div className="ih-field">
              <div className="ih-field-top">
                <span className="ih-field-title">✏️ Texte du hook</span>
                <span className="ih-count">{value.text.length}/60</span>
              </div>
              <div className="ih-input-wrap">
                <input
                  className="ih-input"
                  value={value.text}
                  maxLength={60}
                  placeholder={firstWords || "Ex : GHOST STORY"}
                  onChange={(e) => set("text", e.target.value)}
                />
                {value.text && (
                  <button type="button" className="ih-clear" aria-label="Effacer" onClick={() => set("text", "")}>
                    ✕
                  </button>
                )}
              </div>
              {!value.text.trim() && firstWords ? (
                <p className="ih-note">
                  Laisse vide pour utiliser le début de ton texte : <strong>« {firstWords} »</strong>
                </p>
              ) : (
                <p className="ih-note">Court et percutant : 1 à 4 mots, c'est l'idéal.</p>
              )}
            </div>
'''

CSS_ADD = '''
/* ---------- Champ « Texte du hook » ---------- */
.ih-field {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px;
  border-radius: 14px;
  background: rgba(0, 0, 0, 0.22);
  border: 1px solid rgba(255, 255, 255, 0.08);
}
.ih-field-top { display: flex; align-items: center; justify-content: space-between; }
.ih-field-title { color: #fff; font-size: 13px; font-weight: 800; }
.ih-count { color: #8f93ab; font-size: 11px; font-weight: 700; font-variant-numeric: tabular-nums; }
.ih-input-wrap { position: relative; display: flex; }
.ih-input {
  width: 100%;
  box-sizing: border-box;
  padding: 12px 40px 12px 14px;
  border-radius: 12px;
  border: 1.5px solid rgba(255, 255, 255, 0.14);
  background: rgba(10, 12, 26, 0.75);
  color: #fff;
  font-size: 16px;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  outline: none;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}
.ih-input::placeholder { color: #6f7390; font-weight: 600; text-transform: none; letter-spacing: 0; }
.ih-input:focus { border-color: #ff7a3d; box-shadow: 0 0 0 4px rgba(255, 122, 61, 0.18); }
.ih-clear {
  position: absolute;
  top: 50%;
  right: 8px;
  width: 26px;
  height: 26px;
  transform: translateY(-50%);
  border: 0;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.1);
  color: #cfd2e6;
  font-size: 12px;
  cursor: pointer;
}
.ih-clear:hover { background: rgba(255, 122, 61, 0.5); color: #fff; }
.ih-note strong { color: #ffcf9e; }
'''

tsx = open(TSX, encoding="utf-8").read()
css = open(CSS, encoding="utf-8").read()
if "ih-field" in tsx:
    print("IntroHook.tsx : Déjà installé")
    sys.exit(0)
if tsx.count(OLD) != 1:
    print("ERREUR, rien n'a été modifié :\n  - IntroHook.tsx : bloc « Texte du hook » introuvable")
    sys.exit(1)
open(TSX, "w", encoding="utf-8").write(tsx.replace(OLD, NEW, 1))
open(CSS, "w", encoding="utf-8").write(css.rstrip() + "\n" + CSS_ADD)
print("IntroHook.tsx : OK")
print("introHook.css : OK")