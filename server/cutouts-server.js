// ----- Images indépendantes (personnage, objet…) : elles entrent à l'écran depuis un côté et restent à leur place -----
const MAX_CUTOUTS = 5;

function readCutouts(list, userId) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_CUTOUTS).map((c) => ({
    file: findUpload(userId, c?.image, "image"),
    entrance: pick(c?.entrance, ["bottom", "top", "left", "right", "fade", "pop"]),
    x: pick(c?.x, ["left", "center", "right"]),
    y: pick(c?.y, ["bottom", "center", "top"]),
    height: num(c?.height, 15, 100, 60),
    start: num(c?.start, 0, MAX_SECONDS, 0),
    duration: num(c?.duration, 0, MAX_SECONDS, 0), // 0 = jusqu'à la fin
    speed: num(c?.speed, 0.2, 3, 0.8),
  }));
}

// Prépare chaque image et le morceau de filtre qui la fait entrer (et sortir) au bon moment
async function prepareCutouts(settings, work, total, W, H) {
  const layers = [];
  for (const [k, c] of settings.cutouts.entries()) {
    const file = `cutout${k}.png`;
    const boxH = Math.round((H * c.height) / 100);
    await ffmpeg([...safeInput(c.file), "-vf", `scale=${Math.round(W * 0.92)}:${boxH}:force_original_aspect_ratio=decrease,format=rgba`, "-frames:v", "1", path.join(work, file)]);

    const S = c.start.toFixed(3);
    const D = c.speed.toFixed(3);
    const E = c.duration > 0 ? Math.min(c.start + c.duration, total) : null;
    // p : 0 → 1 pendant l'entrée (et 1 → 0 pendant la sortie), e : même chose en douceur (ralentit à la fin)
    const p = E ? `min(clip((t-${S})/${D},0,1),clip((${E.toFixed(3)}-t)/${D},0,1))` : `clip((t-${S})/${D},0,1)`;
    const e = `(1-pow(1-${p},3))`;
    const X = { left: "W*0.04", center: "(W-w)/2", right: "W-w-W*0.04" }[c.x];
    const Y = { bottom: "H-h", center: "(H-h)/2", top: "H*0.04" }[c.y];
    let x = X;
    let y = Y;
    if (c.entrance === "bottom") y = `H+((${Y})-H)*${e}`;
    if (c.entrance === "top") y = `-h+((${Y})+h)*${e}`;
    if (c.entrance === "left") x = `-w+((${X})+w)*${e}`;
    if (c.entrance === "right") x = `W+((${X})-W)*${e}`;

    let filter = "format=rgba";
    if (c.entrance === "fade") {
      filter += `,fade=t=in:st=${S}:d=${D}:alpha=1`;
      if (E) filter += `,fade=t=out:st=${Math.max(c.start, E - c.speed).toFixed(3)}:d=${D}:alpha=1`;
    }
    if (c.entrance === "pop") {
      const size = `if(lt(${p},0.7),0.3+0.85*${p}/0.7,1.15-0.15*(${p}-0.7)/0.3)`;
      filter += `,scale=w='max(2,trunc(iw*${size}/2)*2)':h=-2:eval=frame`;
    }
    const enable = E ? `between(t,${S},${E.toFixed(3)})` : `gte(t,${S})`;
    layers.push({ file, filter, x, y, enable });
  }
  return layers;
}