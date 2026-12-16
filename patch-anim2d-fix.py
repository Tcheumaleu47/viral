#!/usr/bin/env python3
# Corrige l'écran noir de « Animation vectorielle 2D » :
# 1) les projets sauvegardés par la 1re version sont réparés à l'ouverture
# 2) en cas d'erreur, un message s'affiche (au lieu d'un écran noir) avec un bouton de secours
import os, sys

FILE = os.path.expanduser("~/viral/src/components/anim2d/Anim2DStudio.tsx")
MARK = "Anim2DSafe"

EDITS = [
    (
        'import { useEffect, useMemo, useRef, useState } from "react";',
        'import { Component, useEffect, useMemo, useRef, useState } from "react";\nimport type { ReactNode } from "react";',
    ),
    (
        "    if (raw) return { ...DEFAULT, ...JSON.parse(raw) };",
        "    if (raw) {\n"
        "      const p: Project = { ...DEFAULT, ...JSON.parse(raw) };\n"
        "      // Réparation des projets sauvegardés par une ancienne version\n"
        '      if (typeof p.voice !== "string") p.voice = "browser";\n'
        '      if (typeof p.rate !== "number" || !Number.isFinite(p.rate)) p.rate = 1;\n'
        "      if (!Array.isArray(p.scenes)) p.scenes = [];\n"
        "      p.scenes = p.scenes.filter((s) => s && s.anim && Array.isArray(s.anim.objects));\n"
        '      if (!STARTERS.some((s) => s.id === p.starter)) p.starter = "talk";\n'
        '      if (typeof p.musicName !== "string") p.musicName = "";\n'
        '      if (typeof p.musicVolume !== "number") p.musicVolume = 0.25;\n'
        "      return p;\n"
        "    }",
    ),
    (
        "export default Anim2DStudio;",
        "// Filet de sécurité : une erreur affiche un message au lieu d'un écran noir\n"
        "class Anim2DSafe extends Component<Props & { children?: ReactNode }, { error: string }> {\n"
        '  state = { error: "" };\n'
        "  static getDerivedStateFromError(e: unknown) {\n"
        "    return { error: e instanceof Error ? e.message : String(e) };\n"
        "  }\n"
        "  render() {\n"
        "    if (!this.state.error) return <Anim2DStudio storageKey={this.props.storageKey} onBack={this.props.onBack} />;\n"
        "    return (\n"
        '      <div className="a2">\n'
        '        <button type="button" className="a2-back" onClick={this.props.onBack}>← Types de vidéo</button>\n'
        '        <section className="a2-card">\n'
        "          <h3>⚠️ Le projet n'a pas pu s'ouvrir</h3>\n"
        '          <p className="a2-empty">Erreur : {this.state.error}</p>\n'
        '          <div className="a2-row">\n'
        '            <button onClick={() => this.setState({ error: "" })}>↻ Réessayer</button>\n'
        "            <button\n"
        '              className="a2-del"\n'
        "              onClick={() => {\n"
        '                if (!window.confirm("Effacer ce projet et repartir de zéro ?")) return;\n'
        "                try { localStorage.removeItem(this.props.storageKey); } catch { /* rien */ }\n"
        '                this.setState({ error: "" });\n'
        "              }}\n"
        "            >\n"
        "              🗑 Repartir d'un projet vide\n"
        "            </button>\n"
        "          </div>\n"
        "        </section>\n"
        "      </div>\n"
        "    );\n"
        "  }\n"
        "}\n\n"
        "export default Anim2DSafe;",
    ),
]

with open(FILE, encoding="utf-8") as f:
    text = f.read()
if MARK in text:
    print("Anim2DStudio.tsx : Déjà installé")
    sys.exit(0)
errors = []
for old, new in EDITS:
    if text.count(old) != 1:
        errors.append("texte introuvable → " + old.strip().splitlines()[0][:70])
    else:
        text = text.replace(old, new, 1)
if errors:
    print("ERREUR, rien n'a été modifié :")
    for e in errors:
        print("  -", e)
    print("(as-tu bien collé la nouvelle version de Anim2DStudio.tsx ?)")
    sys.exit(1)
with open(FILE, "w", encoding="utf-8") as f:
    f.write(text)
print("Anim2DStudio.tsx : OK")