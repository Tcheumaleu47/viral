#!/usr/bin/env bash
# Crée les 2 vidéos de démonstration de l'étape Format : edit TikTok (9:16) et edit YouTube (16:9)
# Elles utilisent tes photos de ~/viral/apercu-images (4 premières images)
set -e
OUT="$HOME/viral/public/formats"
TMP="$(mktemp -d)"
mkdir -p "$OUT"
mapfile -t PHOTOS < <(find "$HOME/viral/apercu-images" -maxdepth 1 -type f \( -iname '*.jpg' -o -iname '*.jpeg' -o -iname '*.png' -o -iname '*.webp' \) | sort | head -4)
if [ ${#PHOTOS[@]} -lt 2 ]; then echo "Mets au moins 2 images dans ~/viral/apercu-images"; exit 1; fi
FONT="$(fc-match -f '%{file}' 'DejaVu Serif:bold')"
FPS=30
GRADE="eq=contrast=1.12:saturation=1.18:gamma=0.97,colorbalance=rs=0.04:bs=-0.05:rh=0.05:bh=-0.04,vignette=angle=PI/5"

# ---------- TikTok 9:16 : coupe toutes les 0,7 s, punch, flash, secousse ----------
W=360; H=640; N=21   # 21 images vidéo = 0,7 s
i=0; : > "$TMP/t.txt"
for k in 0 1 2 3 4 5 6 7; do
  P="${PHOTOS[$((k % ${#PHOTOS[@]}))]}"
  if [ $((k % 4)) -eq 3 ]; then
    Z="z='1.1+0.2*exp(-on/3)':x='iw/2-(iw/zoom/2)+(iw/zoom)*0.025*sin(on*2.3)*exp(-on/6)':y='ih/2-(ih/zoom/2)+(ih/zoom)*0.025*cos(on*1.9)*exp(-on/6)'"
    FX=",fade=t=in:st=0:d=0.12:color=white"
  else
    Z="z='1.08+0.12*exp(-on/4)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
    FX=""
  fi
  ffmpeg -nostdin -loglevel error -y -i "$P" -vf "scale=$((W*2)):$((H*2)):force_original_aspect_ratio=increase,crop=$((W*2)):$((H*2)):(iw-ow)/2:(ih-oh)*0.18,zoompan=$Z:d=$N:s=${W}x${H}:fps=$FPS$FX,$GRADE,format=yuv420p" -frames:v $N -c:v libx264 -preset veryfast -crf 24 "$TMP/t$k.mp4"
  echo "file '$TMP/t$k.mp4'" >> "$TMP/t.txt"
done
# Titre qui grossit (comme une intro), puis sous-titres avec un mot mis en valeur
ffmpeg -nostdin -loglevel error -y -f concat -safe 0 -i "$TMP/t.txt" -vf "\
drawtext=fontfile='$FONT':text='LA LÉGENDE':fontcolor=white:borderw=2:bordercolor=black@0.6:fontsize=14:x=(w-tw)/2:y=h*0.42:enable='between(t,0.0,0.28)',\
drawtext=fontfile='$FONT':text='LA LÉGENDE':fontcolor=white:borderw=2:bordercolor=black@0.6:fontsize=17:x=(w-tw)/2:y=h*0.42:enable='between(t,0.28,0.56)',\
drawtext=fontfile='$FONT':text='LA LÉGENDE':fontcolor=white:borderw=2:bordercolor=black@0.6:fontsize=20:x=(w-tw)/2:y=h*0.42:enable='between(t,0.56,0.84)',\
drawtext=fontfile='$FONT':text='LA LÉGENDE':fontcolor=white:borderw=2:bordercolor=black@0.6:fontsize=24:x=(w-tw)/2:y=h*0.42:enable='between(t,0.84,1.12)',\
drawtext=fontfile='$FONT':text='LA LÉGENDE':fontcolor=white:borderw=2:bordercolor=black@0.6:fontsize=28:x=(w-tw)/2:y=h*0.42:enable='between(t,1.12,1.4)',\
drawtext=fontfile='$FONT':text='IL TRAVERSA':fontcolor=white:borderw=2:bordercolor=black@0.6:fontsize=17:x=(w-tw)/2:y=h*0.62:enable='between(t,1.4,2.8)',\
drawtext=fontfile='$FONT':text='LES ALPES':fontcolor=0xFFD400:borderw=2:bordercolor=black@0.6:fontsize=24:x=(w-tw)/2:y=h*0.66:enable='between(t,1.4,2.8)',\
drawtext=fontfile='$FONT':text='SANS JAMAIS':fontcolor=white:borderw=2:bordercolor=black@0.6:fontsize=17:x=(w-tw)/2:y=h*0.62:enable='between(t,2.8,4.2)',\
drawtext=fontfile='$FONT':text='RECULER':fontcolor=0xFFD400:borderw=2:bordercolor=black@0.6:fontsize=24:x=(w-tw)/2:y=h*0.66:enable='between(t,2.8,4.2)',\
drawtext=fontfile='$FONT':text='ATTENDS':fontcolor=white:borderw=2:bordercolor=black@0.6:fontsize=17:x=(w-tw)/2:y=h*0.62:enable='gte(t,4.2)',\
drawtext=fontfile='$FONT':text='LA FIN':fontcolor=0xFFD400:borderw=2:bordercolor=black@0.6:fontsize=24:x=(w-tw)/2:y=h*0.66:enable='gte(t,4.2)'" \
  -an -c:v libx264 -preset veryfast -crf 24 -movflags +faststart "$OUT/tiktok.mp4"
echo "  ✓ tiktok.mp4 (9:16)"

# ---------- YouTube 16:9 : fond flou, bandes cinéma, avancée douce ----------
W=640; H=360; N=42   # 1,4 s par image
: > "$TMP/y.txt"
for k in 0 1 2 3; do
  P="${PHOTOS[$((k % ${#PHOTOS[@]}))]}"
  ffmpeg -nostdin -loglevel error -y -i "$P" -filter_complex "\
[0:v]scale=$W:$H:force_original_aspect_ratio=increase,crop=$W:$H,gblur=sigma=25,eq=brightness=-0.18:saturation=0.8,loop=loop=-1:size=1,trim=end_frame=$N,setpts=N/$FPS/TB[bg];\
[0:v]scale=$((H*2*9/16)):$((H*2)):force_original_aspect_ratio=increase,crop=$((H*2*9/16)):$((H*2)):(iw-ow)/2:(ih-oh)*0.18,zoompan=z='1+0.06*(1-cos(PI*on/$N))/2':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=$N:s=$((H*9/16/2*2))x$H:fps=$FPS[fg];\
[bg][fg]overlay=(W-w)/2:0,drawbox=x=0:y=0:w=iw:h=ih*0.07:color=black:t=fill,drawbox=x=0:y=ih*0.93:w=iw:h=ih*0.07:color=black:t=fill,fade=t=in:st=0:d=0.25,$GRADE,format=yuv420p" \
    -frames:v $N -c:v libx264 -preset veryfast -crf 24 "$TMP/y$k.mp4"
  echo "file '$TMP/y$k.mp4'" >> "$TMP/y.txt"
done
ffmpeg -nostdin -loglevel error -y -f concat -safe 0 -i "$TMP/y.txt" -vf "\
drawtext=fontfile='$FONT':text='Napoléon, la légende':fontcolor=white:borderw=2:bordercolor=black@0.6:fontsize=20:x=(w-tw)/2:y=h*0.80:enable='lt(t,2.8)',\
drawtext=fontfile='$FONT':text='Le récit complet':fontcolor=white:borderw=2:bordercolor=black@0.6:fontsize=20:x=(w-tw)/2:y=h*0.80:enable='gte(t,2.8)'" \
  -an -c:v libx264 -preset veryfast -crf 24 -movflags +faststart "$OUT/youtube.mp4"
echo "  ✓ youtube.mp4 (16:9)"
rm -rf "$TMP"
echo "Terminé : vidéos de l'étape Format créées."