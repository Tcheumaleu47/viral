#!/usr/bin/env python3
# Page « Mes paramètres » : Profil, Sécurité, Services et clés (+ « Déconnecter mes autres appareils »)
import os, sys

ROOT = os.path.expanduser("~/viral")
P = {
    "index": os.path.join(ROOT, "server/index.js"),
    "app": os.path.join(ROOT, "src/App.tsx"),
}
NEEDED = ["server/account.js", "src/components/SettingsPage.tsx", "src/components/settings.css"]
MARK = {"index": "./account.js", "app": "SettingsPage"}


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


errors = []
for n in NEEDED:
    if not os.path.exists(os.path.join(ROOT, n)):
        errors.append("Fichier manquant : " + n)
if errors:
    print("ERREUR, rien n'a été modifié :")
    for e in errors:
        print("  -", e)
    sys.exit(1)

index = read(P["index"])
first_import = index.splitlines()[0]

EDITS = {
    "index": [
        (first_import, 'import { handleProfile, handlePassword, handleLogoutOthers, handleServices } from "./account.js";\n' + first_import),
        # Chaque session note quand elle a été créée (pour « déconnecter les autres appareils »)
        ("JSON.stringify({ id: userId, exp: Date.now() + 7 * 86_400_000 })", "JSON.stringify({ id: userId, iat: Date.now(), exp: Date.now() + 7 * 86_400_000 })"),
        ("    return data.exp > Date.now() ? data.id : null;", "    return data.exp > Date.now() ? { id: data.id, iat: Number(data.iat) || 0 } : null;"),
        (
            '  const id = readToken(getCookie(req, "session"));\n  return id ? readUsers().find((u) => u.id === id) || null : null;',
            '  const token = readToken(getCookie(req, "session"));\n'
            "  if (!token) return null;\n"
            "  const user = readUsers().find((u) => u.id === token.id);\n"
            "  // Les sessions ouvertes avant « Déconnecter mes autres appareils » ne marchent plus\n"
            "  return user && token.iat >= (user.sessionsAfter || 0) ? user : null;",
        ),
        (
            '      if (route === "POST /api/logout") {',
            "      // Page « Mes paramètres »\n"
            '      if (route.startsWith("POST /api/account/") || route === "GET /api/account/services") {\n'
            "        const me = currentUser(req);\n"
            '        if (!me) return send(res, 401, { error: "Connecte-toi." });\n'
            "        const ctx = { readUsers, writeUsers, hashPassword, checkPassword, setSession, publicUser, send };\n"
            '        if (route === "GET /api/account/services") return await handleServices(ctx, res);\n'
            '        if (tooMany(ip)) return send(res, 429, { error: "Trop d\'essais. Réessaie dans une minute." });\n'
            '        if (route === "POST /api/account/profile") return handleProfile(ctx, me, await readJson(req), res);\n'
            '        if (route === "POST /api/account/password") return handlePassword(ctx, me, await readJson(req), res);\n'
            '        if (route === "POST /api/account/logout-others") return handleLogoutOthers(ctx, me, res);\n'
            "      }\n\n"
            '      if (route === "POST /api/logout") {',
        ),
    ],
    "app": [
        ('import SideMenu from "./components/SideMenu";', 'import SideMenu from "./components/SideMenu";\nimport SettingsPage from "./components/SettingsPage";'),
        ("interface WorkspaceProps {\n  user: User;\n  onLogout: () => void;\n}", "interface WorkspaceProps {\n  user: User;\n  onLogout: () => void;\n  onUserChange: (user: User) => void;\n}"),
        ("function Workspace({ user, onLogout }: WorkspaceProps) {", "function Workspace({ user, onLogout, onUserChange }: WorkspaceProps) {"),
        (
            '        {activePage === "Paramètres" && (\n'
            '          <div className="kv-empty">\n'
            '            <div aria-hidden="true">🚧</div>\n'
            "            <h3>Paramètres</h3>\n"
            "            <p>Cette fonctionnalité sera développée prochainement.</p>\n"
            '            <button className="kv-secondary" onClick={() => goTo("Dashboard")}>\n'
            "              Retour au Dashboard\n"
            "            </button>\n"
            "          </div>\n"
            "        )}",
            '        {activePage === "Paramètres" && <SettingsPage user={user} onUserChange={onUserChange} />}',
        ),
        ("<Workspace key={user.id} user={user} onLogout={handleLogout} />", "<Workspace key={user.id} user={user} onLogout={handleLogout} onUserChange={setUser} />"),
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