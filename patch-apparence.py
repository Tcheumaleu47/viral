#!/usr/bin/env python3
# Mes paramètres : onglets « 🎨 Couleur du site » et « 🖥️ Interface » (thème, taille, police, animations)
import os, sys

ROOT = os.path.expanduser("~/viral")
P = {
    "settings": os.path.join(ROOT, "src/components/SettingsPage.tsx"),
    "app": os.path.join(ROOT, "src/App.tsx"),
}
NEEDED = ["src/appearance.ts", "src/components/AppearancePanel.tsx", "src/components/appearance.css"]
MARK = {"settings": "AppearancePanel", "app": "applyAppearance"}


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


errors = []
for n in NEEDED:
    if not os.path.exists(os.path.join(ROOT, n)):
        errors.append("Fichier manquant : " + n)
if not os.path.exists(P["settings"]):
    errors.append("Lance d'abord patch-parametres.py (la page Mes paramètres)")
if errors:
    print("ERREUR, rien n'a été modifié :")
    for e in errors:
        print("  -", e)
    sys.exit(1)

EDITS = {
    "settings": [
        ('import "./settings.css";', 'import "./settings.css";\nimport { ColorTab, InterfaceTab } from "./AppearancePanel";'),
        ('type Tab = "profile" | "security" | "services";', 'type Tab = "profile" | "security" | "services" | "color" | "ui";'),
        (
            '  { id: "services", label: "🔌 Services et clés" },',
            '  { id: "services", label: "🔌 Services et clés" },\n  { id: "color", label: "🎨 Couleur du site" },\n  { id: "ui", label: "🖥️ Interface" },',
        ),
        (
            '      {tab === "services" && <ServicesTab />}',
            '      {tab === "services" && <ServicesTab />}\n      {tab === "color" && <ColorTab userId={user.id} />}\n      {tab === "ui" && <InterfaceTab userId={user.id} />}',
        ),
    ],
    "app": [
        ('import SideMenu from "./components/SideMenu";', 'import SideMenu from "./components/SideMenu";\nimport { APPEARANCE_DEFAULT, applyAppearance, loadAppearance } from "./appearance";'),
        (
            "  const pageKey = `viral-page-${user.id}`;",
            "  const pageKey = `viral-page-${user.id}`;\n\n"
            "  // Couleur et interface choisies dans « Mes paramètres » (remises par défaut à la déconnexion)\n"
            "  useEffect(() => {\n"
            "    applyAppearance(loadAppearance(user.id));\n"
            "    return () => applyAppearance(APPEARANCE_DEFAULT);\n"
            "  }, [user.id]);",
        ),
    ],
}

out = {}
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

if errors:
    print("ERREUR, rien n'a été modifié :")
    for e in errors:
        print("  -", e)
    sys.exit(1)

for key, text in out.items():
    with open(P[key], "w", encoding="utf-8") as f:
        f.write(text)
    print(os.path.basename(P[key]) + " : OK")