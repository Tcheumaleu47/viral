#!/usr/bin/env bash
# Crée les aperçus animés (GIF) de l'étape Scènes dans public/scenes
set -e
OUT="$HOME/viral/public/scenes"
AURA=1   # 1 = effet « Aura » (noir et blanc, contraste, halo) · 0 = couleurs d'origine
TMP="$(mktemp -d)"
mkdir -p "$OUT"
W=640; H=480

# 4 images originales dessinées par ffmpeg (aucune photo externe)
# 1. Coucher de soleil sur les montagnes
ffmpeg -loglevel error -y -f lavfi -i "color=black:s=${W}x${H},format=rgb24" -frames:v 1 -vf "geq=\
r='if(lt(Y,300+40*sin(X/50)+25*sin(X/17)),if(lt(hypot(X-430,Y-250),60),255,255-Y*0.25),if(lt(Y,360+30*sin(X/35+1)),90,40))':\
g='if(lt(Y,300+40*sin(X/50)+25*sin(X/17)),if(lt(hypot(X-430,Y-250),60),220,120-Y*0.15),if(lt(Y,360+30*sin(X/35+1)),40,20))':\
b='if(lt(Y,300+40*sin(X/50)+25*sin(X/17)),if(lt(hypot(X-430,Y-250),60),120,150-Y*0.1),if(lt(Y,360+30*sin(X/35+1)),90,60))'" "$TMP/a.png"
# 2. Nuit étoilée avec la lune
ffmpeg -loglevel error -y -f lavfi -i "color=black:s=${W}x${H},format=rgb24" -frames:v 1 -vf "geq=\
r='if(lt(Y,380+25*sin(X/60)),if(lt(hypot(X-180,Y-130),45),235,if(gt(random(1),0.996),255,10+Y*0.05)),15)':\
g='if(lt(Y,380+25*sin(X/60)),if(lt(hypot(X-180,Y-130),45),235,if(gt(random(1),0.996),255,20+Y*0.08)),30)':\
b='if(lt(Y,380+25*sin(X/60)),if(lt(hypot(X-180,Y-130),45),210,if(gt(random(1),0.996),255,60+Y*0.15)),40)'" "$TMP/b.png"
# 3. Océan et soleil
ffmpeg -loglevel error -y -f lavfi -i "color=black:s=${W}x${H},format=rgb24" -frames:v 1 -vf "geq=\
r='if(lt(Y,250),if(lt(hypot(X-320,Y-170),50),255,120+Y*0.3),20+10*sin(X/12+Y/3))':\
g='if(lt(Y,250),if(lt(hypot(X-320,Y-170),50),245,190+Y*0.15),110+20*sin(X/12+Y/3))':\
b='if(lt(Y,250),if(lt(hypot(X-320,Y-170),50),190,250),170+30*sin(X/12+Y/3))'" "$TMP/c.png"
# 4. Dunes roses
ffmpeg -loglevel error -y -f lavfi -i "color=black:s=${W}x${H},format=rgb24" -frames:v 1 -vf "geq=\
r='if(lt(Y,260+50*sin(X/90)),250,if(lt(Y,340+40*sin(X/70+2)),235,200))':\
g='if(lt(Y,260+50*sin(X/90)),160+Y*0.2,if(lt(Y,340+40*sin(X/70+2)),140,100))':\
b='if(lt(Y,260+50*sin(X/90)),200,if(lt(Y,340+40*sin(X/70+2)),120,90))'" "$TMP/d.png"

# Tes photos : mets-les dans ~/viral/apercu-images (1.jpg, 2.jpg...). Il en faut 1 à 4,
# les places restantes gardent les dessins.
i=0
while IFS= read -r f; do
  L=$(echo abcd | cut -c$((i+1)))
  ffmpeg -nostdin -loglevel error -y -i "$f" -vf "scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H}:(iw-ow)/2:(ih-oh)*0.18,format=rgb24" -frames:v 1 "$TMP/$L.png"
  echo "  photo $((i+1)) : $(basename "$f")"
  i=$((i+1))
done < <(find "$HOME/viral/apercu-images" -maxdepth 1 -type f \( -iname '*.jpg' -o -iname '*.jpeg' -o -iname '*.png' -o -iname '*.webp' \) 2>/dev/null | sort | head -4)

# Effet « Aura » : noir et blanc contrasté avec un halo lumineux
PAL="max_colors=96"; USE="dither=bayer:bayer_scale=3"
if [ "$AURA" = 1 ]; then
  PAL="max_colors=48"; USE="dither=none"
  for L in a b c d; do
    ffmpeg -loglevel error -y -i "$TMP/$L.png" -filter_complex "format=gray,eq=contrast=1.35:brightness=-0.04,split[x][y];[y]gblur=sigma=14[g];[x][g]blend=all_mode=screen:all_opacity=0.35,vignette=angle=PI/4,format=rgb24" -frames:v 1 "$TMP/${L}2.png"
    mv "$TMP/${L}2.png" "$TMP/$L.png"
  done
fi

FPS=12; PW=320; PH=240
# Un plan animé : image, mouvement, nombre d'images
shot() {
  local img=$1 z=$2 n=$3 out=$4 extra=$5
  ffmpeg -loglevel error -y -i "$TMP/$img.png" -vf "scale=$((PW*2)):$((PH*2)),zoompan=$z:d=$n:s=${PW}x${PH}:fps=$FPS$extra" -frames:v $n "$out"
}
C="x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
make_gif() {
  local name=$1; shift
  : > "$TMP/list.txt"
  local i=0
  while [ $# -gt 0 ]; do
    shot "$1" "$2" "$3" "$TMP/$name$i.mp4" "$4"
    echo "file '$TMP/$name$i.mp4'" >> "$TMP/list.txt"
    i=$((i+1)); shift 4
  done
  ffmpeg -loglevel error -y -f concat -safe 0 -i "$TMP/list.txt" -vf "split[s0][s1];[s0]palettegen=$PAL:stats_mode=diff[p];[s1][p]paletteuse=$USE:diff_mode=rectangle" -loop 0 "$OUT/$name.gif"
  echo "  ✓ $name.gif"
}
P="z='max(1,1.25-0.25*on/4)':$C"
IN="z='1+0.15*on/11':$C"
OUTZ="z='1.15-0.15*on/11':$C"
FL=",fade=t=in:st=0:d=0.1:color=white"

echo "Création des aperçus dans $OUT"
make_gif burst     a "$P" 5 "" b "$P" 5 "" c "$P" 5 "" d "$P" 5 "" a "$P" 5 "" b "$P" 5 "" c "$P" 5 "" d "$P" 5 ""
make_gif slideshow a "$IN" 12 "" b "$OUTZ" 12 "" c "$IN" 12 "" d "$OUTZ" 12 ""
make_gif slowzoom  b "z='1+0.25*on/48':$C" 48 ""
# Cinématique : 2,5 s par image, la caméra recule doucement
OUTS="z='1.12-0.12*on/30':$C"
make_gif cinematic a "$OUTS" 30 "" b "$OUTS" 30 "" c "$OUTS" 30 "" d "$OUTS" 30 ""
# Rythmé : coupe toutes les 0,7 s, deux cadrages par image
YC="y='ih/2-(ih/zoom/2)'"
make_gif rhythm    a "z=1.25:x=0:$YC" 8 "" a "z=1.6:x='(iw-iw/zoom)*0.8':$YC" 8 "" b "z=1.25:x='iw-iw/zoom':$YC" 8 "" b "z=1.6:x='(iw-iw/zoom)*0.2':$YC" 8 "" c "z=1.05:$C" 8 "" c "z=1.6:$C" 8 "" d "z=1.25:x=0:$YC" 8 "" d "z=1.6:x='(iw-iw/zoom)*0.8':$YC" 8 ""
# Fixe : 1,5 s par image, aucun mouvement
make_gif fixed     a "z=1:$C" 18 "" b "z=1:$C" 18 "" c "z=1:$C" 18 "" d "z=1:$C" 18 ""
# Styles 2.0
E="(1-cos(PI*on/36))/2"
BARS=",drawbox=x=0:y=0:w=iw:h=ih*0.08:color=black:t=fill,drawbox=x=0:y=ih*0.92:w=iw:h=ih*0.08:color=black:t=fill"
make_gif cinematic2 a "z='1+0.18*$E':x='(iw-iw/zoom)*(0.3+0.3*$E)':y='(ih-ih/zoom)*(0.3+0.25*$E)'" 36 ",fade=t=in:st=0:d=0.3$BARS" b "z=1.2:x='(iw-iw/zoom)*$E':$YC" 36 ",fade=t=in:st=0:d=0.3$BARS" c "z='1.2-0.2*$E':x='(iw-iw/zoom)*(0.7-0.25*$E)':y='(ih-ih/zoom)*(0.6-0.15*$E)'" 36 ",fade=t=in:st=0:d=0.3$BARS" d "z=1.15:x='iw/2-(iw/zoom/2)':y='(ih-ih/zoom)*(1-$E)'" 36 ",fade=t=in:st=0:d=0.3$BARS"
PL="z='1.25+0.2*exp(-on/3)':x='(iw-iw/zoom)*0.25':$YC"
PR="z='1.25+0.2*exp(-on/3)':x='(iw-iw/zoom)*0.75':$YC"
SH="z=1.5:x='iw/2-(iw/zoom/2)+(iw/zoom)*0.03*sin(on*2.1)*exp(-on/6)':y='ih/2-(ih/zoom/2)+(ih/zoom)*0.03*cos(on*1.7)*exp(-on/6)'"
DR="z='1+0.6*(on/6)*(on/6)':$C"
WF=",fade=t=in:st=0:d=0.1:color=white"
make_gif rhythm2   a "$PL" 6 "" a "$PR" 6 "" b "$SH" 6 "" b "$DR" 6 "$WF" c "$PL" 6 "" c "$PR" 6 "" d "$SH" 6 "" d "$DR" 6 "$WF"
ST="z='1+0.08*exp(-on/4)+0.015*on/18':$C"
make_gif fixed2    a "$ST" 18 "$WF" b "$ST" 18 "$WF" c "$ST" 18 "$WF" d "$ST" 18 "$WF"
rm -rf "$TMP"
echo "Terminé : 9 aperçus animés créés."