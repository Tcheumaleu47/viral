import os
p = os.path.expanduser("~/viral/creer-formats.sh")
s = open(p, encoding="utf-8").read()
old = "drawtext=fontfile='$FONT':text='LA LÉGENDE':fontcolor=white:borderw=2:bordercolor=black@0.6:fontsize='14+14*min(t,1.4)/1.4':x=(w-tw)/2:y=h*0.42:enable='lt(t,1.4)',\\\n"
steps = [(0.0, 0.28, 14), (0.28, 0.56, 17), (0.56, 0.84, 20), (0.84, 1.12, 24), (1.12, 1.4, 28)]
new = "".join(
    f"drawtext=fontfile='$FONT':text='LA LÉGENDE':fontcolor=white:borderw=2:bordercolor=black@0.6:fontsize={size}:x=(w-tw)/2:y=h*0.42:enable='between(t,{a},{b})',\\\n"
    for a, b, size in steps
)
if "fontsize=28" in s:
    print("Déjà corrigé, rien à faire.")
elif s.count(old) != 1:
    print("ERREUR : ligne du titre introuvable. Rien n'a été modifié.")
else:
    open(p, "w", encoding="utf-8").write(s.replace(old, new))
    print("OK : titre corrigé (taille par paliers, sans calcul qui fait planter ffmpeg).")