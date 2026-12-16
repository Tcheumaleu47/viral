import os
p = os.path.expanduser("~/viral/server/story.js")
s = open(p, encoding="utf-8").read()
changes = [
    # 1. Nouveaux réglages (Texte → Vidéo seulement : Récit n'envoie jamais subtitleAnim)
    ('''    boxOpacity: num(input.boxOpacity, 10, 100, 60),''',
     '''    boxOpacity: num(input.boxOpacity, 10, 100, 60),
    plan: input.subtitleAnim ? readPlan(input.plan) : null,
    edits: input.subtitleAnim && Array.isArray(input.edits) ? input.edits.slice(0, 20).map(readEdit) : null,'''),
    # 2. Retouches image par image
    ('''  for (const [i, source] of settings.images.entries()) await prepareImage(source, path.join(work, `img${i}.png`), settings, W, H);''',
     '''  for (const [i, source] of settings.images.entries()) {
    const target = path.join(work, `img${i}.png`);
    if (settings.edits?.[i]) await prepareEdited(source, target, settings.edits[i], settings.look, W, H);
    else await prepareImage(source, target, settings, W, H);
  }'''),
    # 3. Scènes animées à la place du diaporama fixe
    ('''  const loopStart = frame;
  let last = "img0.png";
  for (let i = 0; frame < totalFrames; i++) {
    last = `img${i % settings.images.length}.png`;
    add(last, loopStart + (i + 1) * settings.imageSeconds * FPS);
  }
  list.push(`file '${last}'`);''',
     '''  if (settings.plan) {
    list.push(...(await planClips(settings, work, total, W, H)));
  } else {
    const loopStart = frame;
    let last = "img0.png";
    for (let i = 0; frame < totalFrames; i++) {
      last = `img${i % settings.images.length}.png`;
      add(last, loopStart + (i + 1) * settings.imageSeconds * FPS);
    }
    list.push(`file '${last}'`);
  }'''),
    # 4. Fondu au noir à la fin
    ('''  graph.push(`[${current}]ass=text.ass${pad},format=yuv420p[vout]`);''',
     '''  const outro = settings.plan?.outro ? `,fade=t=out:st=${Math.max(0, total - 0.8).toFixed(3)}:d=0.8` : "";
  graph.push(`[${current}]ass=text.ass${pad}${outro},format=yuv420p[vout]`);'''),
    # 5. Texte d'accroche en grand pendant la scène Accroche
    ('''  if (settings.subtitles) {''',
     r'''  if (settings.plan?.hook && settings.plan.hookText) {
    const hook = assText(settings.plan.hookText.toLocaleUpperCase("fr-FR"));
    event(0, settings.plan.hook.seconds, "Caption", `{\\an5\\pos(${W / 2},${Math.round(H * 0.3)})\\b1\\bord6\\fs${Math.round(sub * 1.6)}\\c&H00D4FF&\\fad(150,150)}${hook}`);
  }
  if (settings.subtitles) {'''),
    # 6. Outils
    ('''// Prépare chaque image une seule fois : cadrage puis couleurs''',
     r'''// ----- Scènes (Texte → Vidéo) -----
function readPlan(p) {
  if (!p || typeof p !== "object") return null;
  const scene = (sc, styles) => (sc && sc.on ? { seconds: num(sc.seconds, 1, 15, 5), style: pick(sc.style, styles) } : null);
  return {
    hook: scene(p.hook, ["burst", "slideshow"]),
    develop: scene(p.develop, ["slideshow", "burst"]),
    highlight: scene(p.highlight, ["slowzoom", "slideshow"]),
    main: pick(p.main, ["cinematic", "rhythm", "fixed"]),
    transition: pick(p.transition, ["cut", "fade", "flash"]),
    speed: pick(p.speed, ["normal", "slow", "fast"]),
    shuffle: Boolean(p.shuffle),
    loop: Boolean(p.loop),
    outro: Boolean(p.outro),
    // Les émojis ne passent pas dans la police de la vidéo : on les retire
    hookText: String(p.hookText || "").replace(/[{}\\]|\p{Extended_Pictographic}|\uFE0F/gu, "").replace(/\s+/g, " ").trim().slice(0, 60),
    start: Math.trunc(num(p.start, 0, 19, 0)),
  };
}

function readEdit(e) {
  return {
    fit: pick(e?.fit, ["cover", "blur", "black"]),
    brightness: num(e?.brightness, 0, 200, 100),
    contrast: num(e?.contrast, 0, 200, 100),
    saturation: num(e?.saturation, 0, 200, 100),
    gray: num(e?.gray, 0, 100, 0),
    zoom: num(e?.zoom, 100, 300, 100),
    x: num(e?.x, 0, 100, 50),
    y: num(e?.y, 0, 100, 50),
  };
}

// Image retouchée : cadrage (recadrer, fond flouté ou fond noir), zoom, position et couleurs
async function prepareEdited(source, target, e, look, W, H) {
  const z = e.zoom / 100;
  const [x, y] = [e.x / 100, e.y / 100];
  const [zw, zh] = [Math.round(W * z), Math.round(H * z)];
  const flat = "[0:v]format=rgba,split[s1][s2];[s1]drawbox=c=black:t=fill[k];[k][s2]overlay=format=auto,format=rgb24";
  let graph;
  if (e.fit === "cover") {
    graph = `${flat},scale=${zw}:${zh}:force_original_aspect_ratio=increase,crop=${W}:${H}:(iw-${W})*${x}:(ih-${H})*${y}`;
  } else if (e.fit === "blur") {
    graph = `${flat},split[a][b];[a]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},gblur=sigma=40,eq=brightness=-0.12[bg];[b]scale=${zw}:${zh}:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)*${x}:(H-h)*${y}`;
  } else {
    graph = `${flat},scale=${zw}:${zh}:force_original_aspect_ratio=decrease[fg];color=black:s=${W}x${H}[bg];[bg][fg]overlay=(W-w)*${x}:(H-h)*${y}`;
  }
  const sat = look.saturation * (e.saturation / 100) * (1 - e.gray / 100);
  graph += `,eq=brightness=${(look.brightness + (e.brightness - 100) / 200).toFixed(3)}:contrast=${(look.contrast * e.contrast / 100).toFixed(3)}:saturation=${sat.toFixed(3)}`;
  if (look.sepia) graph += ",colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131";
  if (look.vignette) graph += ",vignette=angle=PI/4.5";
  await ffmpeg([...safeInput(source), "-filter_complex", graph + ",format=yuv420p", "-frames:v", "1", target]);
}

// Découpe la vidéo en plans animés : Accroche, Développement, Mise en valeur puis Vidéo principale
async function planClips(settings, work, total, W, H) {
  const p = settings.plan;
  const n = settings.images.length;
  let order = settings.images.map((_, i) => i);
  if (p.shuffle) {
    let seed = 7;
    for (let i = order.length - 1; i > 0; i--) {
      seed = (seed * 9301 + 49297) % 233280;
      const j = Math.floor((seed / 233280) * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
  }
  const first = p.start % n;
  order = [...order.slice(first), ...order.slice(0, first)];
  let k = 0;
  const nextImage = () => order[k++ % n];
  const shots = [];
  const cut = (seconds, length, motions) => {
    for (let t = 0, m = 0; t < seconds - 0.05; t += length, m++) {
      shots.push({ image: nextImage(), seconds: Math.min(length, seconds - t), motion: motions[m % motions.length] });
    }
  };

  let used = 0;
  for (const scene of [p.hook, p.develop, p.highlight]) {
    if (!scene) continue;
    const seconds = Math.min(scene.seconds, Math.max(0, total - used - 1));
    if (seconds <= 0) continue;
    if (scene.style === "burst") cut(seconds, 0.4, ["punch"]);
    else if (scene.style === "slideshow") cut(seconds, 0.9, ["zoomin", "zoomout"]);
    else shots.push({ image: nextImage(), seconds, motion: "slowzoom" });
    used += seconds;
  }

  const remain = Math.max(0.5, total - used);
  const speed = { slow: 1.4, normal: 1, fast: 0.7 }[p.speed];
  if (p.main === "cinematic") cut(remain, Math.min(7, Math.max(3, remain / n)) * speed, ["zoomin", "panright", "zoomout", "panleft"]);
  else if (p.main === "rhythm") cut(remain, 1.6 * speed, ["zoomin", "zoomout", "punch"]);
  else cut(remain, settings.imageSeconds, ["none"]);
  if (p.loop) shots[shots.length - 1].image = order[0];

  // Chaque plan devient un petit clip ; les durées sont comptées en images pour ne rien décaler
  const lines = [];
  let frames = 0;
  let clock = 0;
  for (const [i, shot] of shots.entries()) {
    clock += shot.seconds;
    const count = Math.max(2, Math.round(clock * FPS) - frames);
    frames += count;
    await renderShot(work, `seg${i}.mp4`, `img${shot.image}.png`, shot.motion, count, p, W, H);
    lines.push(`file 'seg${i}.mp4'`);
  }
  return lines;
}

async function renderShot(work, name, image, motion, count, p, W, H) {
  const strength = { slow: 0.08, normal: 0.12, fast: 0.18 }[p.speed];
  const center = "x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'";
  const z = {
    none: `z=1:${center}`,
    zoomin: `z='1+${strength}*on/${count}':${center}`,
    zoomout: `z='${1 + strength}-${strength}*on/${count}':${center}`,
    slowzoom: `z='1+0.2*on/${count}':${center}`,
    punch: `z='max(1,1.22-0.22*on/5)':${center}`,
    panright: `z=${1 + strength}:x='(iw-iw/zoom)*on/${count}':y='ih/2-(ih/zoom/2)'`,
    panleft: `z=${1 + strength}:x='(iw-iw/zoom)*(1-on/${count})':y='ih/2-(ih/zoom/2)'`,
  }[motion];
  const long = count >= FPS * 0.3;
  const transition =
    p.transition === "fade" && long ? ",fade=t=in:st=0:d=0.25"
    : p.transition === "flash" && long ? ",fade=t=in:st=0:d=0.12:color=white"
    : "";
  await ffmpeg(
    ["-i", image, "-vf", `scale=${W * 2}:${H * 2},zoompan=${z}:d=${count}:s=${W}x${H}:fps=${FPS}${transition},format=yuv420p`,
      "-frames:v", String(count), "-c:v", "libx264", "-preset", "ultrafast", "-crf", "18", "-r", String(FPS), name],
    { cwd: work }
  );
}

// Prépare chaque image une seule fois : cadrage puis couleurs'''),
]
if "function planClips(" in s:
    print("Déjà installé, rien à faire.")
elif "function markWords(" not in s:
    print("ERREUR : installe d'abord patch-mots-serveur.py.")
else:
    missing = [i + 1 for i, (old, _) in enumerate(changes) if s.count(old) != 1]
    if missing:
        print("ERREUR : code attendu introuvable (morceaux", missing, "). Rien n'a été modifié.")
    else:
        for old, new in changes:
            s = s.replace(old, new)
        open(p, "w", encoding="utf-8").write(s)
        print("OK : scènes animées installées dans le serveur.")