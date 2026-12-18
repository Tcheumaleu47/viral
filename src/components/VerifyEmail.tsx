import { useEffect, useRef, useState } from "react";
import type { User } from "../types";
import "./verify.css";

// Écran affiché juste après l'inscription (ou un changement d'email) :
// on entre le code à 6 chiffres reçu par email pour prouver que l'adresse est à nous.
interface Props {
  user: User;
  onUserChange: (user: User) => void;
  onLogout: () => void;
}

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data: { error?: string; user?: User } = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || "Une erreur est survenue.");
  return data;
}

export default function VerifyEmail({ user, onUserChange, onLogout }: Props) {
  const [digits, setDigits] = useState(["", "", "", "", "", ""]);
  const [state, setState] = useState<"idle" | "busy" | "ok" | "bad">("idle");
  const [error, setError] = useState("");
  const [wait, setWait] = useState(60);
  const [note, setNote] = useState("");
  const cells = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => { cells.current[0]?.focus(); }, []);
  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  async function check(code: string) {
    setState("busy");
    setError("");
    try {
      const data = await post("/api/account/verify", { code });
      setState("ok");
      setTimeout(() => data.user && onUserChange(data.user), 900);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur.");
      setState("bad");
      setDigits(["", "", "", "", "", ""]);
      setTimeout(() => { setState("idle"); cells.current[0]?.focus(); }, 450);
    }
  }

  function put(i: number, value: string) {
    const d = value.replace(/\D/g, "").split("");
    if (!d.length) {
      setDigits((v) => v.map((x, k) => (k === i ? "" : x)));
      return;
    }
    const next = [...digits];
    d.slice(0, 6 - i).forEach((x, k) => (next[i + k] = x));
    setDigits(next);
    setError("");
    const after = Math.min(i + d.length, 5);
    cells.current[after]?.focus();
    if (next.every(Boolean)) void check(next.join(""));
  }

  async function resend() {
    setError("");
    setNote("");
    try {
      await post("/api/account/verify/resend", {});
      setWait(60);
      setNote("Nouveau code envoyé ✓");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur.");
    }
  }

  return (
    <div className="vf">
      <div className="vf-card">
        <div className="vf-mono"><i className="vf-rec" /> VÉRIFICATION · ÉTAPE 1/1</div>
        <h1>Vérifie ton email</h1>
        <p className="vf-lead">
          On a envoyé un code à 6 chiffres à <strong>{user.email}</strong>. Il expire dans 10 minutes.
        </p>
        {user.mailInTerminal && (
          <p className="vf-dev">L'envoi d'emails n'est pas encore réglé : le code s'affiche dans le terminal où tourne le serveur.</p>
        )}

        <div className={`vf-code ${state}`} role="group" aria-label="Code de vérification">
          {digits.map((d, i) => (
            <input
              key={i}
              ref={(el) => { cells.current[i] = el; }}
              value={d}
              inputMode="numeric"
              autoComplete={i === 0 ? "one-time-code" : "off"}
              maxLength={6}
              aria-label={`Chiffre ${i + 1}`}
              disabled={state === "busy" || state === "ok"}
              onChange={(e) => put(i, e.target.value)}
              onKeyDown={(e) => { if (e.key === "Backspace" && !d && i > 0) cells.current[i - 1]?.focus(); }}
              onPaste={(e) => { e.preventDefault(); put(0, e.clipboardData.getData("text")); }}
            />
          ))}
        </div>

        <p className={`vf-msg${error ? " err" : ""}`} aria-live="polite">
          {state === "ok" ? "Adresse vérifiée ✓" : state === "busy" ? "Vérification…" : error || note || "\u00a0"}
        </p>

        <div className="vf-actions">
          <button type="button" className="vf-btn" disabled={wait > 0 || state === "busy"} onClick={() => void resend()}>
            {wait > 0 ? `Renvoyer le code (${wait} s)` : "Renvoyer le code"}
          </button>
          <button type="button" className="vf-link" onClick={onLogout}>Mauvaise adresse ? Se déconnecter</button>
        </div>
        <span className="vf-scan" aria-hidden="true" />
      </div>
    </div>
  );
}
