import os
home = os.path.expanduser("~/viral/")
files = {
    "serveur": home + "server/story.js",
    "scenes": home + "src/components/steps/ScenesStep.tsx",
    "apercu": home + "src/components/steps/VideoPreview.tsx",
    "recap": home + "src/components/steps/MontageRecap.tsx",
    "gif": home + "creer-apercus.sh",
}
E = "(1-cos(PI*on/${count}))/2"
changes = {
    "serveur": [
        ('''    main: pick(p.main, ["cinematic", "rhythm", "fixed"]),''',
         '''    main: pick(p.main, ["cinematic", "rhythm", "fixed", "cinematic2", "rhythm2", "fixed2"]),'''),
        ('''  } else {
    // Fixe : 1,5 s par image, aucun mouvement''',
         '''  } else if (p.main === "rhythm2") {
    // Rythmé 2.0 : un coup par temps (punch gauche, punch droite, secousse, plongée avec flash)
    const moves = ["punchL", "punchR", "shake", "drop"];
    for (let t = 0, m = 0; t < remain - 0.05; m++) {
      const image = nextImage();
      for (const motion of [moves[(2 * m) % 4], moves[(2 * m + 1) % 4]]) {
        if (t >= remain - 0.05) break;
        const seconds = Math.min(0.5 * speed, remain - t);
        shots.push({ image, seconds, motion });
        t += seconds;
      }
    }
  } else if (p.main === "cinematic2") {
    // Cinématique 2.0 : mouvements fluides (accélération douce), diagonales, bandes cinéma
    cut(remain, 3 * speed, ["kbIn", "kbPan", "kbOut", "kbRise"]);
  } else if (p.main === "fixed2") {
    // Fixe 2.0 : l'image arrive avec un petit impact puis respire à peine
    cut(remain, 1.5, ["settle"]);
  } else {
    // Fixe : 1,5 s par image, aucun mouvement'''),
        ('''    panleft: `z=${1 + strength}:x='(iw-iw/zoom)*(1-on/${count})':y='ih/2-(ih/zoom/2)'`,
  }[motion];''',
         '''    panleft: `z=${1 + strength}:x='(iw-iw/zoom)*(1-on/${count})':y='ih/2-(ih/zoom/2)'`,
    // Styles 2.0
    punchL: `z='1.25+0.2*exp(-on/3)':x='(iw-iw/zoom)*0.25':y='ih/2-(ih/zoom/2)'`,
    punchR: `z='1.25+0.2*exp(-on/3)':x='(iw-iw/zoom)*0.75':y='ih/2-(ih/zoom/2)'`,
    shake: `z=1.5:x='iw/2-(iw/zoom/2)+(iw/zoom)*0.03*sin(on*2.1)*exp(-on/6)':y='ih/2-(ih/zoom/2)+(ih/zoom)*0.03*cos(on*1.7)*exp(-on/6)'`,
    drop: `z='1+0.6*(on/${count})*(on/${count})':${center}`,
    kbIn: `z='1+0.18*EASE':x='(iw-iw/zoom)*(0.3+0.3*EASE)':y='(ih-ih/zoom)*(0.3+0.25*EASE)'`,
    kbPan: `z=1.2:x='(iw-iw/zoom)*EASE':y='ih/2-(ih/zoom/2)'`,
    kbOut: `z='1.2-0.2*EASE':x='(iw-iw/zoom)*(0.7-0.25*EASE)':y='(ih-ih/zoom)*(0.6-0.15*EASE)'`,
    kbRise: `z=1.15:x='iw/2-(iw/zoom/2)':y='(ih-ih/zoom)*(1-EASE)'`,
    settle: `z='1+0.08*exp(-on/4)+0.015*on/${count}':${center}`,
  }[motion].replaceAll("EASE", `''' + E + '''`);'''),
        ('''    : p.transition === "flash" && long ? ",fade=t=in:st=0:d=0.12:color=white"
    : "";''',
         '''    : p.transition === "flash" && long ? ",fade=t=in:st=0:d=0.12:color=white"
    : "";
  // Styles 2.0 : bandes cinéma, fondu depuis le noir, petit flash d'impact
  const bars = ",drawbox=x=0:y=0:w=iw:h=ih*0.08:color=black:t=fill,drawbox=x=0:y=ih*0.92:w=iw:h=ih*0.08:color=black:t=fill";
  const extra =
    motion.startsWith("kb") ? bars + (p.transition === "cut" ? ",fade=t=in:st=0:d=0.3" : "")
    : motion === "settle" || motion === "drop" ? ",fade=t=in:st=0:d=0.1:color=white"
    : "";'''),
        ('''fps=${FPS}${transition},format=yuv420p`''', '''fps=${FPS}${transition}${extra},format=yuv420p`'''),
    ],
    "scenes": [
        ('''  main: "cinematic" | "rhythm" | "fixed";''', '''  main: "cinematic" | "rhythm" | "fixed" | "cinematic2" | "rhythm2" | "fixed2";'''),
        ('''  { id: "fixed", label: "Fixe", text: "Chaque image reste fixe puis la suivante prend le relais. Les images tournent en boucle.", tag: "Simple" },''',
         '''  { id: "fixed", label: "Fixe", text: "Chaque image reste fixe puis la suivante prend le relais. Les images tournent en boucle.", tag: "Simple" },
  { id: "cinematic2", label: "Cinématique 2.0", text: "Mouvements très fluides en diagonale, montée de caméra, bandes cinéma et fondus. Rendu film.", tag: "Nouveau" },
  { id: "rhythm2", label: "Rythmé 2.0", text: "Un coup par temps : punch à gauche, à droite, secousse et plongée avec flash. Parfait avec le beat.", tag: "Nouveau" },
  { id: "fixed2", label: "Fixe 2.0", text: "Chaque image arrive avec un petit impact lumineux puis respire à peine. Simple mais vivant.", tag: "Nouveau" },'''),
        ('''kind === "cinematic" ? 2500 : 3000;''', '''kind === "cinematic" ? 2500 : kind === "rhythm2" ? 500 : kind === "fixed2" ? 1500 : 3000;'''),
        ('''    : kind === "cinematic" ? `sc-zoomout ${every}ms linear`''',
         '''    : kind === "cinematic" ? `sc-zoomout ${every}ms linear`
    : kind === "cinematic2" ? `sc-zoomin ${every}ms ease-in-out`
    : kind === "rhythm2" ? "sc-punch 0.35s ease-out"
    : kind === "fixed2" ? "sc-punch 0.25s ease-out"'''),
    ],
    "apercu": [
        ('''  else if (plan.main === "rhythm") {''',
         '''  else if (plan.main === "rhythm2") {
    const moves = ["punchL", "punchR", "shake", "drop"];
    for (let t = 0, m = 0; t < remain - 0.05; m++) {
      const image = next();
      for (const motion of [moves[(2 * m) % 4], moves[(2 * m + 1) % 4]]) {
        if (t >= remain - 0.05) break;
        const seconds = Math.min(0.5 * speed, remain - t);
        push(image, seconds, motion, "main");
        t += seconds;
      }
    }
  } else if (plan.main === "cinematic2") cut(remain, 3 * speed, ["kbIn", "kbPan", "kbOut", "kbRise"], "main");
  else if (plan.main === "fixed2") cut(remain, 1.5, ["settle"], "main");
  else if (plan.main === "rhythm") {'''),
        ('''  const at = (zoom: number, x = 0.5) => {
    const room = ((zoom - 1) / (2 * zoom)) * 100;
    return `scale(${zoom}) translateX(${((0.5 - x) * 2 * room).toFixed(2)}%)`;
  };''',
         '''  const at = (zoom: number, x = 0.5, y = 0.5) => {
    const room = ((zoom - 1) / (2 * zoom)) * 100;
    return `scale(${zoom}) translate(${((0.5 - x) * 2 * room).toFixed(2)}%, ${((0.5 - y) * 2 * room).toFixed(2)}%)`;
  };
  const f = (time - shot.start) * 30;
  const e = (1 - Math.cos(Math.PI * t)) / 2;'''),
        ('''    case "tightR": return at(1.6, 0.8);''',
         '''    case "tightR": return at(1.6, 0.8);
    case "punchL": return at(1.25 + 0.2 * Math.exp(-f / 3), 0.25);
    case "punchR": return at(1.25 + 0.2 * Math.exp(-f / 3), 0.75);
    case "shake": return `${at(1.5)} translate(${(-3 * Math.sin(f * 2.1) * Math.exp(-f / 6)).toFixed(2)}%, ${(-3 * Math.cos(f * 1.7) * Math.exp(-f / 6)).toFixed(2)}%)`;
    case "drop": return at(1 + 0.6 * t * t);
    case "kbIn": return at(1 + 0.18 * e, 0.3 + 0.3 * e, 0.3 + 0.25 * e);
    case "kbPan": return at(1.2, e);
    case "kbOut": return at(1.2 - 0.2 * e, 0.7 - 0.25 * e, 0.6 - 0.15 * e);
    case "kbRise": return at(1.15, 0.5, 1 - e);
    case "settle": return at(1 + 0.08 * Math.exp(-f / 4) + 0.015 * t);'''),
        ('''          {filter.vignette && <span style={vignette} />}
          {showTransition && (''',
         '''          {filter.vignette && <span style={vignette} />}
          {shot?.motion.startsWith("kb") && (
            <>
              <span style={{ position: "absolute", left: 0, right: 0, top: 0, height: "8%", background: "#000" }} />
              <span style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "8%", background: "#000" }} />
            </>
          )}
          {shot && (shot.motion === "settle" || shot.motion === "drop" || (shot.motion.startsWith("kb") && plan.transition === "cut")) && time - shot.start < 0.3 && (
            <span key={`x${shot.start}`} style={{ position: "absolute", inset: 0, background: shot.motion.startsWith("kb") ? "#000" : "#fff", animation: `${shot.motion.startsWith("kb") ? "vp-dark 0.3s" : "vp-flash 0.1s"} ease-out forwards` }} />
          )}
          {showTransition && ('''),
    ],
    "recap": [
        ('''const MAIN_NAMES: Record<ScenePlan["main"], string> = { cinematic: "Cinématique", rhythm: "Rythmé", fixed: "Fixe" };''',
         '''const MAIN_NAMES: Record<ScenePlan["main"], string> = { cinematic: "Cinématique", rhythm: "Rythmé", fixed: "Fixe", cinematic2: "Cinématique 2.0", rhythm2: "Rythmé 2.0", fixed2: "Fixe 2.0" };'''),
    ],
    "gif": [
        ('''rm -rf "$TMP"
echo "Terminé : 6 aperçus animés créés."''',
         '''# Styles 2.0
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
echo "Terminé : 9 aperçus animés créés."'''),
    ],
}
texts = {k: open(v, encoding="utf-8").read() for k, v in files.items()}
if "rhythm2" in texts["serveur"] and "rhythm2" in texts["scenes"]:
    print("Déjà installé, rien à faire.")
else:
    missing = [f"{k} {i + 1}" for k, lst in changes.items() for i, (o, _) in enumerate(lst) if texts[k].count(o) != 1]
    if missing:
        print("ERREUR : code attendu introuvable :", ", ".join(missing), ". Rien n'a été modifié.")
    else:
        for k, lst in changes.items():
            for o, n in lst:
                texts[k] = texts[k].replace(o, n)
            open(files[k], "w", encoding="utf-8").write(texts[k])
        print("OK : styles Cinématique 2.0, Rythmé 2.0 et Fixe 2.0 installés.")