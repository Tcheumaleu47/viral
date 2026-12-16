import { useEffect, useState } from "react";
import type { Format } from "../../../types";
import VectorStudio from "./VectorStudio";
import { TEMPLATES, makeTemplate, newAnim, renderSvg, sizeOf, uid, type VectorAnim } from "./vectorEngine";
import "./vectorStudio.css";

const MAX_ANIMS = 8;

interface Props {
  format: Format;
  anims: VectorAnim[];
  setAnims: (anims: VectorAnim[]) => void;
}

// Miniature : image fixe, et l'animation se joue quand on passe la souris dessus
function Thumb({ anim, W, H }: { anim: VectorAnim; W: number; H: number }) {
  const [t, setT] = useState(anim.duration * 0.7);
  const [hover, setHover] = useState(false);
  useEffect(() => {
    if (!hover) {
      setT(anim.duration * 0.7);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const loop = (now: number) => {
      setT(((now - t0) / 1000) % anim.duration);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [hover, anim]);
  return (
    <div
      className="vp-thumb"
      style={{ aspectRatio: `${W} / ${H}` }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      dangerouslySetInnerHTML={{ __html: renderSvg(anim, t, W, H) }}
    />
  );
}

function VectorPanel({ format, anims, setAnims }: Props) {
  const { W, H } = sizeOf(format);
  const [editing, setEditing] = useState<VectorAnim | null>(null);

  function save(anim: VectorAnim) {
    setAnims(anims.some((a) => a.id === anim.id) ? anims.map((a) => (a.id === anim.id ? anim : a)) : [...anims, anim]);
    setEditing(null);
  }
  const change = (id: string, part: Partial<VectorAnim>) => setAnims(anims.map((a) => (a.id === id ? { ...a, ...part } : a)));
  const full = anims.length >= MAX_ANIMS;

  return (
    <div className="vp">
      <div className="vp-new">
        <button className="vp-create" disabled={full} onClick={() => setEditing(newAnim(`Animation ${anims.length + 1}`))}>
          ✦ Créer une animation
        </button>
        <span className="vp-or">ou pars d'un modèle :</span>
        {TEMPLATES.map((tp) => (
          <button key={tp.id} className="vp-tpl" disabled={full} onClick={() => setEditing({ ...makeTemplate(tp.id, W, H), id: uid() })}>
            {tp.label}
          </button>
        ))}
      </div>
      {full && <p className="vp-note">Maximum {MAX_ANIMS} animations par vidéo.</p>}

      {anims.length > 0 && (
        <div className="vp-list">
          {anims.map((a) => (
            <article key={a.id} className="vp-card">
              <Thumb anim={a} W={W} H={H} />
              <div className="vp-info">
                <strong>{a.name}</strong>
                <small>{a.objects.length} objet(s) · {a.duration} s · survole pour voir</small>
                <label>Apparaît à <input type="number" min={0} step={0.5} value={a.start} onChange={(e) => change(a.id, { start: Math.max(0, Number(e.target.value) || 0) })} /> s</label>
                <label>Reste <input type="number" min={0} step={0.5} value={a.hold} onChange={(e) => change(a.id, { hold: Math.max(0, Number(e.target.value) || 0) })} /> s <small>(0 = durée de l'animation)</small></label>
                <label className="vp-check"><input type="checkbox" checked={a.loop} onChange={(e) => change(a.id, { loop: e.target.checked })} /> Rejouer en boucle</label>
                <div className="vp-actions">
                  <button onClick={() => setEditing(a)}>✏️ Modifier</button>
                  <button onClick={() => setAnims([...anims, { ...structuredClone(a), id: uid(), name: a.name + " (copie)" }])} disabled={full}>⧉</button>
                  <button className="vp-del" onClick={() => window.confirm(`Supprimer « ${a.name} » ?`) && setAnims(anims.filter((x) => x.id !== a.id))}>🗑</button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {editing && <VectorStudio W={W} H={H} initial={editing} onSave={save} onClose={() => setEditing(null)} />}
    </div>
  );
}

export default VectorPanel;

