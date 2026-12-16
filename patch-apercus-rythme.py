import os
p = os.path.expanduser("~/viral/creer-apercus.sh")
s = open(p, encoding="utf-8").read()
changes = [
    ('''make_gif cinematic a "z='1+0.12*on/30':$C" 30 "" c "z=1.15:x='(iw-iw/zoom)*on/30':y='ih/2-(ih/zoom/2)'" 30 "" d "z='1.12-0.12*on/30':$C" 30 ""''',
     '''# Cinématique : 2,5 s par image, la caméra recule doucement
OUTS="z='1.12-0.12*on/30':$C"
make_gif cinematic a "$OUTS" 30 "" b "$OUTS" 30 "" c "$OUTS" 30 "" d "$OUTS" 30 ""'''),
    ('''make_gif rhythm    c "$IN" 10 "$FL" d "$OUTZ" 10 "$FL" a "$P" 10 "$FL" b "$IN" 10 "$FL" c "$OUTZ" 10 "$FL"''',
     '''# Rythmé : coupe toutes les 0,7 s, deux cadrages par image
YC="y='ih/2-(ih/zoom/2)'"
make_gif rhythm    a "z=1.25:x=0:$YC" 8 "" a "z=1.6:x='(iw-iw/zoom)*0.8':$YC" 8 "" b "z=1.25:x='iw-iw/zoom':$YC" 8 "" b "z=1.6:x='(iw-iw/zoom)*0.2':$YC" 8 "" c "z=1.05:$C" 8 "" c "z=1.6:$C" 8 "" d "z=1.25:x=0:$YC" 8 "" d "z=1.6:x='(iw-iw/zoom)*0.8':$YC" 8 ""'''),
    ('''make_gif fixed     d "z=1:$C" 18 "" a "z=1:$C" 18 "" b "z=1:$C" 18 ""''',
     '''# Fixe : 1,5 s par image, aucun mouvement
make_gif fixed     a "z=1:$C" 18 "" b "z=1:$C" 18 "" c "z=1:$C" 18 "" d "z=1:$C" 18 ""'''),
]
if "Rythmé : coupe toutes les 0,7 s" in s:
    print("Déjà installé, rien à faire.")
else:
    missing = [i + 1 for i, (old, _) in enumerate(changes) if s.count(old) != 1]
    if missing:
        print("ERREUR : code attendu introuvable (morceaux", missing, "). Rien n'a été modifié.")
    else:
        for old, new in changes:
            s = s.replace(old, new)
        open(p, "w", encoding="utf-8").write(s)
        print("OK : aperçus GIF au nouveau rythme.")