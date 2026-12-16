import { useEffect, useState } from "react";
import type { Format } from "../../types";
import { getFile, putFile } from "./flowStore";
import "./subtitleHooks.css";

// Un effet d'accroche : au moment où le mot est dit, le mot, ses lettres ou une image grossit
export interface SubtitleHook {
  word: number; // position du mot dans le texte
  target: "word" | "letters" | "image";
  effect: "boom" | "soft";
  seconds: number;
  image?: string; // clé de l'image dans le stockage du navigateur
  original?: string; // l'image avant détourage (pour revenir en arrière)
}

const TARGETS: { id: SubtitleHook["target"]; label: string; hint: string }[] = [
  { id: "word", label: "🔤 Le mot", hint: "Le mot apparaît en gros au-dessus des sous-titres." },
  { id: "letters", label: "🔠 Lettre par lettre", hint: "Chaque lettre grossit l'une après l'autre." },
  { id: "image", label: "🖼️ Une image", hint: "Une image (détourée ou non) surgit à l'écran." },
];
const EFFECTS: { id: SubtitleHook["effect"]; label: string; hint: string }[] = [
  { id: "boom", label: "💥 Boom", hint: "Rapide, avec un flash et une secousse." },
  { id: "soft", label: "🌊 Doux", hint: "Apparition lente qui grossit doucement." },
];
const MAX_HOOKS = 12;

const clean = (w: string) => w.replace(/^[«"'(]+|[.,;:!?…»"')]+$/g, "");

interface SubtitleHooksProps {
  words: string[];
  format: Format;
  color: string;
  font: string;
  hooks: SubtitleHook[];
  setHooks: (hooks: SubtitleHook[]) => void;
}

function SubtitleHooks({ words, format, color, font, hooks, setHooks }: SubtitleHooksProps) {
  const [picked, setPicked] = useState<number | null>(null);
  const [replay, setReplay] = useState(0);
  const [imageUrl, setImageUrl] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const index = picked === null ? -1 : hooks.findIndex((h) => h.word === picked);
  const hook = index >= 0 ? hooks[index] : null;

  // Image de l'effet choisi, lue dans le stockage du navigateur
  useEffect(() => {
    let url = "";
    let cancelled = false;
    setImageUrl("");
    if (hook?.target === "image" && hook.image) {
      getFile(hook.image)
        .then((file) => {
          if (!file || cancelled) return;
          url = URL.createObjectURL(file);
          setImageUrl(url);
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [hook?.target, hook?.image]);

  function update(change: Partial<SubtitleHook>) {
    if (!hook) return;
    setHooks(hooks.map((h, i) => (i === index ? { ...h, ...change } : h)));
    setReplay((n) => n + 1);
  }

  function add() {
    if (picked === null || hooks.length >= MAX_HOOKS) return;
    const fresh: SubtitleHook = { word: picked, target: "word", effect: "boom", seconds: 1.5 };
    setHooks([...hooks, fresh].sort((a, b) => a.word - b.word));
    setReplay((n) => n + 1);
  }

  function remove() {
    if (!hook) return;
    setHooks(hooks.filter((_, i) => i !== index));
  }

  async function chooseImage(file: File | undefined) {
    if (!file) return;
    setError("");
    if (!file.type.startsWith("image/")) return setError("Choisis une image (JPG, PNG ou WEBP).");
    if (file.size > 15 * 1024 * 1024) return setError("Image trop lourde : 15 Mo maximum.");
    const key = `hook-img-${Date.now()}`;
    await putFile(key, file);
    update({ image: key, original: undefined });
  }

  // Détourage (comme « Supprimer l'arrière-plan » dans CapCut) : fait par ton serveur
  async function removeBackground() {
    if (!hook?.image) return;
    setError("");
    setBusy("✂️ Détourage en cours… (la toute première fois, le serveur télécharge l'outil : 1 à 2 minutes)");
    try {
      const file = await getFile(hook.image);
      if (!file) throw new Error("Image introuvable, choisis-la à nouveau.");
      const response = await fetch("/api/remove-bg", { method: "POST", headers: { "Content-Type": file.type || "image/png" }, body: file });
      if (!response.ok) {
        const data: { error?: string } = await response.json().catch(() => ({}));
        throw new Error(data.error || "Le détourage a échoué.");
      }
      const key = `hook-cut-${Date.now()}`;
      await putFile(key, new File([await response.blob()], "detoure.png", { type: "image/png" }));
      update({ image: key, original: hook.original ?? hook.image });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Le détourage a échoué.");
    } finally {
      setBusy("");
    }
  }

  const word = picked !== null ? clean(words[picked] ?? "") : "";
  const big = word.toLocaleUpperCase("fr-FR");
  const vertical = format === "9:16";

  return (
    <div className="hk">
      <p className="hk-title">🪝 Effets d'accroche (hooks)</p>
      <p className="hk-help">
        Clique sur un mot : au moment où la voix le dit, <strong>le mot</strong>, <strong>ses lettres</strong> ou{" "}
        <strong>une image</strong> grossit à l'écran, en <strong>boom</strong> ou en <strong>doux</strong>. ({hooks.length}/{MAX_HOOKS})
      </p>

      <div className="hk-words">
        {words.map((w, i) => {
          const has = hooks.find((h) => h.word === i);
          return (
            <button
              key={i}
              type="button"
              className={`hk-word${picked === i ? " on" : ""}${has ? " has" : ""}`}
              onClick={() => {
                setPicked(picked === i ? null : i);
                setReplay((n) => n + 1);
                setError("");
              }}
            >
              {has ? (has.target === "image" ? "🖼️ " : has.effect === "boom" ? "💥 " : "🌊 ") : ""}
              {w}
            </button>
          );
        })}
      </div>

      {picked !== null && (
        <div className="hk-panel">
          <div className="hk-settings">
            <p className="hk-picked">
              Mot choisi : <strong>{word || words[picked]}</strong>
            </p>

            {!hook ? (
              <button type="button" className="hk-add" onClick={add} disabled={hooks.length >= MAX_HOOKS}>
                {hooks.length >= MAX_HOOKS ? `Maximum ${MAX_HOOKS} effets` : "＋ Ajouter un effet sur ce mot"}
              </button>
            ) : (
              <>
                <p className="hk-label">Qu'est-ce qui grossit ?</p>
                <div className="hk-choices">
                  {TARGETS.map((t) => (
                    <button key={t.id} type="button" className={hook.target === t.id ? "on" : ""} title={t.hint} onClick={() => update({ target: t.id })}>
                      {t.label}
                    </button>
                  ))}
                </div>

                <p className="hk-label">Effet</p>
                <div className="hk-choices">
                  {EFFECTS.map((e) => (
                    <button key={e.id} type="button" className={hook.effect === e.id ? "on" : ""} title={e.hint} onClick={() => update({ effect: e.id })}>
                      {e.label}
                    </button>
                  ))}
                </div>

                <label className="hk-label">
                  Durée à l'écran · {hook.seconds.toFixed(1)} s
                  <input type="range" min={0.6} max={5} step={0.1} value={hook.seconds} onChange={(e) => update({ seconds: Number(e.target.value) })} />
                </label>

                {hook.target === "image" && (
                  <div className="hk-image">
                    <label className="hk-file">
                      <input type="file" accept="image/*" onChange={(e) => void chooseImage(e.target.files?.[0])} />
                      📂 {hook.image ? "Changer d'image" : "Choisir une image"}
                    </label>
                    {hook.image && (
                      <div className="hk-choices">
                        <button type="button" className="hk-cut" onClick={() => void removeBackground()} disabled={Boolean(busy)}>
                          ✂️ Enlever le fond
                        </button>
                        {hook.original && (
                          <button type="button" onClick={() => update({ image: hook.original, original: undefined })} disabled={Boolean(busy)}>
                            ↩️ Remettre le fond
                          </button>
                        )}
                      </div>
                    )}
                    {busy && <p className="hk-busy">{busy}</p>}
                  </div>
                )}

                {error && <p className="message error-message">{error}</p>}

                <div className="hk-choices">
                  <button type="button" onClick={() => setReplay((n) => n + 1)}>
                    ▶ Revoir l'effet
                  </button>
                  <button type="button" className="hk-remove" onClick={remove}>
                    🗑 Retirer l'effet
                  </button>
                </div>
              </>
            )}
          </div>

          <div className={`hk-stage ${vertical ? "vertical" : "wide"}`}>
            {hook && (
              <div key={replay} className={`hk-anim fx-${hook.effect}`} style={{ ["--hk-color" as string]: color, fontFamily: font }}>
                {hook.effect === "boom" && <span className="hk-flash" />}
                {hook.target === "word" && <span className="hk-big">{big}</span>}
                {hook.target === "letters" && (
                  <span className="hk-big">
                    {[...big].map((ch, j) => (
                      <span key={j} className="hk-letter" style={{ animationDelay: `${j * (hook.effect === "boom" ? 55 : 85)}ms` }}>
                        {ch}
                      </span>
                    ))}
                  </span>
                )}
                {hook.target === "image" &&
                  (imageUrl ? <img className="hk-img" src={imageUrl} alt="" /> : <span className="hk-empty">Choisis une image</span>)}
              </div>
            )}
            <span className="hk-sub">… {words[picked]} …</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default SubtitleHooks;