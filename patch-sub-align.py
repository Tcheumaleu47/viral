#!/usr/bin/env python3
# Sous-titres : alignement (gauche / centre / droite) et hauteur (en haut / au milieu / en bas)
import os, sys

ROOT = os.path.expanduser("~/viral")
S = os.path.join(ROOT, "src/components/steps")
P = {
    "story": os.path.join(ROOT, "server/story.js"),
    "subs": os.path.join(S, "SubtitleStep.tsx"),
    "gen": os.path.join(S, "GenerateVideo.tsx"),
    "preview": os.path.join(S, "VideoPreview.tsx"),
}
MARK = {"story": "subtitleAlign", "subs": "ALIGNS", "gen": "subtitleAlign", "preview": "subs.align"}


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


EDITS = {
    "story": [
        (
            "    subtitleBox: Boolean(input.subtitleAnim && input.subtitleBox),",
            "    subtitleBox: Boolean(input.subtitleAnim && input.subtitleBox),\n"
            '    subtitleAlign: pick(input.subtitleAlign, ["center", "left", "right"]),\n'
            '    subtitlePlace: pick(input.subtitlePlace, ["bottom", "middle", "top"]),',
        ),
        ("function appear(anim, x, y, H) {\n  const at = `\\\\an5\\\\pos(${x},${y})`;", "function appear(anim, x, y, H, an = 5) {\n  const at = `\\\\an${an}\\\\pos(${x},${y})`;"),
        ("return `\\\\an5\\\\move(${x},", "return `\\\\an${an}\\\\move(${x},"),
        (
            '    const y = Math.round(H * (settings.format === "vertical" ? 0.68 : 0.42));',
            "    // Hauteur et alignement choisis par l'utilisateur (\\an4 = gauche, \\an5 = centre, \\an6 = droite)\n"
            '    const y = Math.round(H * { bottom: settings.format === "vertical" ? 0.68 : 0.42, middle: 0.5, top: settings.format === "vertical" ? 0.22 : 0.15 }[settings.subtitlePlace]);\n'
            '    const an = { left: 4, center: 5, right: 6 }[settings.subtitleAlign];\n'
            '    const x = { left: Math.round(W * 0.08), center: W / 2, right: Math.round(W * 0.92) }[settings.subtitleAlign];',
        ),
        ("      const pos = `\\\\an5\\\\pos(${W / 2},${y})`;", "      const pos = `\\\\an${an}\\\\pos(${x},${y})`;"),
        ("      const enter = appear(settings.subtitleAnim, W / 2, y, H);", "      const enter = appear(settings.subtitleAnim, x, y, H, an);"),
    ],
    "subs": [
        ("  boxOpacity: number;", '  boxOpacity: number;\n  align: "left" | "center" | "right"; // alignement des sous-titres\n  place: "bottom" | "middle" | "top"; // hauteur des sous-titres'),
        ("  boxOpacity: 60,", '  boxOpacity: 60,\n  align: "center",\n  place: "bottom",'),
        (
            "const ANIMS: { id: SubtitleAnim; label: string }[] = [",
            'const ALIGNS: { id: SubtitleSettings["align"]; label: string }[] = [\n'
            '  { id: "left", label: "⬅️ À gauche" },\n'
            '  { id: "center", label: "↔️ Centré" },\n'
            '  { id: "right", label: "➡️ À droite" },\n'
            "];\n"
            'const PLACES: { id: SubtitleSettings["place"]; label: string }[] = [\n'
            '  { id: "top", label: "⬆️ En haut" },\n'
            '  { id: "middle", label: "⏺ Au milieu" },\n'
            '  { id: "bottom", label: "⬇️ En bas" },\n'
            "];\n\n"
            "const ANIMS: { id: SubtitleAnim; label: string }[] = [",
        ),
        (
            '            <label style={{ display: "flex", gap: 8, alignItems: "center", color: "#d8dbf0" }}>\n              <input type="checkbox" checked={subs.uppercase}',
            '            <Row label="Position">\n'
            "              <div style={chips}>\n"
            "                {ALIGNS.map((a) => (\n"
            '                  <button key={a.id} style={{ ...chip, ...((subs.align ?? "center") === a.id ? chipOn : {}) }} aria-pressed={(subs.align ?? "center") === a.id} onClick={() => set("align", a.id)}>\n'
            "                    {a.label}\n"
            "                  </button>\n"
            "                ))}\n"
            "              </div>\n"
            '              <div style={{ ...chips, marginTop: 8 }}>\n'
            "                {PLACES.map((p) => (\n"
            '                  <button key={p.id} style={{ ...chip, ...((subs.place ?? "bottom") === p.id ? chipOn : {}) }} aria-pressed={(subs.place ?? "bottom") === p.id} onClick={() => set("place", p.id)}>\n'
            "                    {p.label}\n"
            "                  </button>\n"
            "                ))}\n"
            "              </div>\n"
            "            </Row>\n\n"
            '            <label style={{ display: "flex", gap: 8, alignItems: "center", color: "#d8dbf0" }}>\n              <input type="checkbox" checked={subs.uppercase}',
        ),
        (
            '                ...(subs.box ? { background: boxBackground(subs.boxColor, subs.boxOpacity), padding: "0.15em 0.3em", textShadow: "none" } : {}),',
            '                ...(subs.box ? { background: boxBackground(subs.boxColor, subs.boxOpacity), padding: "0.15em 0.3em", textShadow: "none" } : {}),\n'
            '                textAlign: subs.align ?? "center",\n'
            '                justifySelf: subs.align === "left" ? "start" : subs.align === "right" ? "end" : "center",\n'
            '                alignSelf: subs.place === "top" ? "start" : subs.place === "middle" ? "center" : "end",\n'
            '                margin: subs.place === "top" ? "22% 6% 0" : subs.place === "middle" ? "0 6%" : "0 6% 30%",',
        ),
    ],
    "gen": [
        ("            subtitleAnim: subs.anim,", '            subtitleAnim: subs.anim,\n            subtitleAlign: subs.align ?? "center",\n            subtitlePlace: subs.place ?? "bottom",'),
    ],
    "preview": [
        (
            '                ...(subs.box ? { background: boxBackground(subs.boxColor, subs.boxOpacity), padding: "0.2em 0.45em", borderRadius: 8, textShadow: "none" } : {}),',
            '                ...(subs.box ? { background: boxBackground(subs.boxColor, subs.boxOpacity), padding: "0.2em 0.45em", borderRadius: 8, textShadow: "none" } : {}),\n'
            "                // Alignement et hauteur choisis à l'étape Sous-titres\n"
            '                textAlign: subs.align ?? "center",\n'
            '                ...(subs.align === "left" ? { marginLeft: 0 } : subs.align === "right" ? { marginRight: 0 } : {}),\n'
            '                ...(subs.place === "top" ? { top: "16%", bottom: "auto" } : subs.place === "middle" ? { top: "50%", bottom: "auto", translate: "0 -50%" } : {}),',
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

# Les modèles de sous-titres gardent l'alignement choisi (si les effets d'accroche sont installés)
if "subs" in out:
    old = "introHook: subs.introHook ?? INTRO_HOOK_DEFAULT })}"
    if old in out["subs"]:
        out["subs"] = out["subs"].replace(old, "introHook: subs.introHook ?? INTRO_HOOK_DEFAULT, align: subs.align, place: subs.place })}", 1)

if errors:
    print("ERREUR, rien n'a été modifié :")
    for e in errors:
        print("  -", e)
    sys.exit(1)

for key, text in out.items():
    with open(P[key], "w", encoding="utf-8") as f:
        f.write(text)
    print(os.path.basename(P[key]) + " : OK")