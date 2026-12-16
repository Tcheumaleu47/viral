#!/bin/bash
# Génère des sons originaux pour la bibliothèque du site
set -e
OUT="$1"; mkdir -p "$OUT"
D=150
# Progression Am F C G, 8 s par accord, nappe douce + pulsation basse
chord(){ # $1 $2 $3 fréquences
  echo "(sin(2*PI*$1*t)+0.8*sin(2*PI*$2*t)+0.7*sin(2*PI*$3*t)+0.3*sin(2*PI*$1*2.003*t))"; }
A=$(chord 220 261.63 329.63); F=$(chord 174.61 220 261.63); C=$(chord 196 261.63 329.63); G=$(chord 196 246.94 293.66)
SEL="if(lt(mod(t,32),8),$A,if(lt(mod(t,32),16),$F,if(lt(mod(t,32),24),$C,$G)))"
ENV="(0.6+0.4*sin(PI*mod(t,8)/8))"
BASSF="if(lt(mod(t,32),8),55,if(lt(mod(t,32),16),43.65,if(lt(mod(t,32),24),65.41,49)))"
PULSE="0.9*sin(2*PI*$BASSF*t)*exp(-6*mod(t,0.5))"
ffmpeg -loglevel error -y -f lavfi -i "aevalsrc=exprs='0.11*$SEL*$ENV+0.25*$PULSE':s=44100:d=$D" \
  -af "lowpass=f=2400,aecho=0.8:0.7:180|360:0.35|0.2,afade=t=in:d=3,afade=t=out:st=$((D-4)):d=4,loudnorm=I=-20" \
  -ac 2 -b:a 160k "$OUT/Viral - Musique originale.mp3"
ffmpeg -loglevel error -y -f lavfi -i "anoisesrc=c=pink:a=0.5:d=$D:r=44100" \
  -af "highpass=f=500,lowpass=f=7000,tremolo=f=0.3:d=0.2,afade=t=in:d=2,afade=t=out:st=$((D-3)):d=3,loudnorm=I=-24" \
  -ac 2 -b:a 128k "$OUT/Ambiance - Pluie.mp3"
ffmpeg -loglevel error -y -f lavfi -i "anoisesrc=c=brown:a=0.6:d=$D:r=44100" \
  -af "lowpass=f=900,tremolo=f=0.12:d=0.6,afade=t=in:d=3,afade=t=out:st=$((D-3)):d=3,loudnorm=I=-24" \
  -ac 2 -b:a 128k "$OUT/Ambiance - Vent.mp3"
ffmpeg -loglevel error -y -f lavfi -i "aevalsrc=exprs='0.3*(sin(2*PI*55*t)+0.7*sin(2*PI*82.6*t)+0.4*sin(2*PI*110.3*t)*(0.5+0.5*sin(2*PI*0.05*t))+0.2*sin(2*PI*329.6*t)*(0.5+0.5*sin(2*PI*0.11*t)))':s=44100:d=$D" \
  -af "aecho=0.8:0.8:500|900:0.4|0.3,lowpass=f=1800,afade=t=in:d=4,afade=t=out:st=$((D-4)):d=4,loudnorm=I=-22" \
  -ac 2 -b:a 128k "$OUT/Ambiance - Espace.mp3"
ls -la "$OUT"