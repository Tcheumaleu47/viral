import { useCallback, useEffect, useState } from "react";
import type { User } from "../types";
import "./settings.css";
import { ColorTab, InterfaceTab } from "./AppearancePanel";

type Tab = "profile" | "security" | "services" | "color" | "ui";

const TABS: { id: Tab | "defaults" | "data"; label: string; soon?: boolean }[] = [
  { id: "profile", label: "👤 Profil" },
  { id: "security", label: "🔒 Sécurité" },
  { id: "services", label: "🔌 Services et clés" },
  { id: "color", label: "🎨 Couleur du site" },
  { id: "ui", label: "🖥️ Interface" },
  { id: "defaults", label: "🎬 Réglages par défaut", soon: true },
  { id: "data", label: "💾 Données", soon: true },
];

async function post(url: string, body: unknown) {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data: { error?: string; user?: User } = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Une erreur est survenue.");
  return data;
}

interface SettingsPageProps {
  user: User;
  onUserChange: (user: User) => void;
}

function SettingsPage({ user, onUserChange }: SettingsPageProps) {
  const [tab, setTab] = useState<Tab>("profile");

  return (
    <div className="st">
      <header className="st-head">
        <div className="st-avatar">{user.name.trim().charAt(0).toUpperCase() || "?"}</div>
        <div>
          <h2>Mes paramètres</h2>
          <p>
            {user.name} · {user.email}
          </p>
        </div>
      </header>

      <nav className="st-tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={tab === t.id ? "on" : ""}
            disabled={t.soon}
            onClick={() => !t.soon && setTab(t.id as Tab)}
          >
            {t.label}
            {t.soon && <span className="st-soon">Bientôt</span>}
          </button>
        ))}
      </nav>

      {tab === "profile" && <ProfileTab user={user} onUserChange={onUserChange} />}
      {tab === "security" && <SecurityTab />}
      {tab === "services" && <ServicesTab />}
      {tab === "color" && <ColorTab userId={user.id} />}
      {tab === "ui" && <InterfaceTab userId={user.id} />}
    </div>
  );
}

/* ---------- Profil ---------- */
function ProfileTab({ user, onUserChange }: SettingsPageProps) {
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const emailChanged = email.trim().toLowerCase() !== user.email;
  const changed = name.trim() !== user.name || emailChanged;

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const data = await post("/api/account/profile", { name, email, password });
      if (data.user) onUserChange(data.user);
      setPassword("");
      setMessage({ ok: true, text: "✅ Profil enregistré." });
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : "Erreur." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="st-card">
      <h3>Mon profil</h3>
      <p className="st-help">Ton pseudo s'affiche dans le menu. Ton email sert à te connecter.</p>

      <label className="st-field">
        <span>Pseudo</span>
        <input value={name} maxLength={50} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="st-field">
        <span>Email</span>
        <input type="email" value={email} maxLength={120} onChange={(e) => setEmail(e.target.value)} />
      </label>
      {emailChanged && (
        <label className="st-field st-confirm">
          <span>🔑 Confirme ton mot de passe pour changer d'email</span>
          <input type="password" value={password} autoComplete="current-password" onChange={(e) => setPassword(e.target.value)} />
        </label>
      )}

      {message && <p className={message.ok ? "st-ok" : "st-error"}>{message.text}</p>}
      <div className="st-actions">
        <button type="button" className="st-ghost" disabled={!changed || busy} onClick={() => { setName(user.name); setEmail(user.email); setPassword(""); setMessage(null); }}>
          Annuler
        </button>
        <button type="button" className="st-primary" disabled={!changed || busy || (emailChanged && !password)} onClick={() => void save()}>
          {busy ? "Enregistrement…" : "Enregistrer"}
        </button>
      </div>
    </section>
  );
}

/* ---------- Sécurité ---------- */
function strength(pw: string): { score: number; label: string; color: string } {
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  if (pw.length < 8) return { score: Math.min(s, 1), label: "Trop court (8 caractères minimum)", color: "#ff5c5c" };
  if (s <= 2) return { score: 2, label: "Faible", color: "#ff8f3d" };
  if (s === 3) return { score: 3, label: "Moyen", color: "#f5c542" };
  if (s === 4) return { score: 4, label: "Fort", color: "#7ddc6f" };
  return { score: 5, label: "Très fort", color: "#16c784" };
}

function SecurityTab() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [others, setOthers] = useState<{ ok: boolean; text: string } | null>(null);

  const s = strength(next);
  const mismatch = again.length > 0 && again !== next;
  const ready = current.length > 0 && next.length >= 8 && next === again;

  async function change() {
    setBusy(true);
    setMessage(null);
    try {
      await post("/api/account/password", { current, next });
      setCurrent("");
      setNext("");
      setAgain("");
      setMessage({ ok: true, text: "✅ Mot de passe changé. Tes autres appareils ont été déconnectés." });
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : "Erreur." });
    } finally {
      setBusy(false);
    }
  }

  async function logoutOthers() {
    setOthers(null);
    try {
      await post("/api/account/logout-others", {});
      setOthers({ ok: true, text: "✅ Tous tes autres appareils sont déconnectés. Celui-ci reste connecté." });
    } catch (e) {
      setOthers({ ok: false, text: e instanceof Error ? e.message : "Erreur." });
    }
  }

  const type = show ? "text" : "password";
  return (
    <>
      <section className="st-card">
        <h3>Changer mon mot de passe</h3>
        <label className="st-field">
          <span>Mot de passe actuel</span>
          <input type={type} value={current} autoComplete="current-password" onChange={(e) => setCurrent(e.target.value)} />
        </label>
        <label className="st-field">
          <span>Nouveau mot de passe</span>
          <input type={type} value={next} autoComplete="new-password" onChange={(e) => setNext(e.target.value)} />
        </label>
        {next && (
          <div className="st-meter">
            <div className="st-meter-bar">
              {[1, 2, 3, 4, 5].map((i) => (
                <i key={i} style={{ background: i <= s.score ? s.color : undefined }} />
              ))}
            </div>
            <span style={{ color: s.color }}>{s.label}</span>
          </div>
        )}
        <label className="st-field">
          <span>Répète le nouveau mot de passe</span>
          <input type={type} value={again} autoComplete="new-password" onChange={(e) => setAgain(e.target.value)} />
        </label>
        {mismatch && <p className="st-error">Les deux mots de passe ne sont pas identiques.</p>}
        <label className="st-check">
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Afficher les mots de passe
        </label>

        {message && <p className={message.ok ? "st-ok" : "st-error"}>{message.text}</p>}
        <div className="st-actions">
          <button type="button" className="st-primary" disabled={!ready || busy} onClick={() => void change()}>
            {busy ? "Changement…" : "Changer le mot de passe"}
          </button>
        </div>
      </section>

      <section className="st-card">
        <h3>Appareils connectés</h3>
        <p className="st-help">Tu t'es connecté sur un autre ordinateur ou un téléphone ? Déconnecte-les tous d'un coup. Cet appareil reste connecté.</p>
        {others && <p className={others.ok ? "st-ok" : "st-error"}>{others.text}</p>}
        <div className="st-actions">
          <button type="button" className="st-danger" onClick={() => void logoutOthers()}>
            🚪 Déconnecter mes autres appareils
          </button>
        </div>
      </section>
    </>
  );
}

/* ---------- Services et clés ---------- */
interface Service {
  id: string;
  name: string;
  ok: boolean;
  hint: string;
}
interface Credits {
  used?: number;
  limit?: number;
  reset?: number;
  plan?: string;
  error?: string;
}

function ServicesTab() {
  const [services, setServices] = useState<Service[] | null>(null);
  const [credits, setCredits] = useState<Credits | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/account/services", { cache: "no-store" });
      const data: { services?: Service[]; credits?: Credits | null; error?: string } = await response.json();
      if (!response.ok) throw new Error(data.error || "Impossible de lire l'état des services.");
      setServices(data.services ?? []);
      setCredits(data.credits ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Le serveur ne répond pas.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const percent = credits?.limit ? Math.min(100, Math.round(((credits.used ?? 0) / credits.limit) * 100)) : 0;
  const left = credits?.limit ? Math.max(0, credits.limit - (credits.used ?? 0)) : 0;

  return (
    <>
      <section className="st-card">
        <div className="st-row-head">
          <h3>État de mes services</h3>
          <button type="button" className="st-ghost" onClick={() => void load()} disabled={loading}>
            {loading ? "Vérification…" : "🔄 Vérifier"}
          </button>
        </div>
        <p className="st-help">Tes clés restent dans le fichier .env de ton ordinateur : le site dit seulement si elles sont là, jamais leur valeur.</p>
        {error && <p className="st-error">{error}</p>}
        <ul className="st-services">
          {(services ?? []).map((s) => (
            <li key={s.id} className={s.ok ? "ok" : "ko"}>
              <span className="st-dot">{s.ok ? "✓" : "!"}</span>
              <div>
                <strong>{s.name}</strong>
                <small>{s.id === "session" && !s.ok ? "Sans SESSION_SECRET, chaque redémarrage du serveur te déconnecte. Commande : " : ""}{s.hint}</small>
              </div>
              {!s.ok && /^(cd |sudo |python|echo )/.test(s.hint) && (
                <button
                  type="button"
                  className="st-copy"
                  onClick={() => {
                    void navigator.clipboard?.writeText(s.hint);
                    setCopied(s.id);
                  }}
                >
                  {copied === s.id ? "Copié ✓" : "Copier la commande"}
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      {credits && (
        <section className="st-card">
          <h3>🗣️ Crédits ElevenLabs</h3>
          {credits.error ? (
            <p className="st-error">{credits.error}</p>
          ) : (
            <>
              <p className="st-help">
                Plan <strong>{credits.plan || "?"}</strong> · 1 caractère = 1 crédit avec la voix multilingue.
              </p>
              <div className="st-credits">
                <i style={{ width: `${percent}%`, background: percent > 85 ? "#ff5c5c" : percent > 60 ? "#f5c542" : "#35d6b0" }} />
              </div>
              <p className="st-credits-text">
                <strong>{left.toLocaleString("fr-FR")}</strong> crédits restants sur {credits.limit?.toLocaleString("fr-FR")} ({percent} % utilisés)
                {credits.reset ? ` · remise à zéro le ${new Date(credits.reset * 1000).toLocaleDateString("fr-FR")}` : ""}
              </p>
            </>
          )}
        </section>
      )}
    </>
  );
}

export default SettingsPage;