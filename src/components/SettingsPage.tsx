import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import type { NotifPrefs, User } from "../types";
import "./settings.css";
import { ColorTab, InterfaceTab } from "./AppearancePanel";

// Page « Mes paramètres », style salle de montage : chaque section est une piste de la timeline,
// la piste choisie s'ouvre seule dans le moniteur.
type Tab = "profile" | "contact" | "notifs" | "security" | "services" | "look" | "data";

const ICONS: Record<Tab, ReactNode> = {
  profile: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>,
  contact: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  notifs: <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10 20a2 2 0 0 0 4 0" /></>,
  security: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  services: <><path d="M9 7V3M15 7V3M6 7h12v4a6 6 0 0 1-12 0zM12 17v4" /></>,
  look: <><circle cx="12" cy="12" r="9" /><path d="M12 3a9 9 0 0 0 0 18z" /></>,
  data: <><ellipse cx="12" cy="6" rx="8" ry="3" /><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6" /></>,
};

const ALL_TRACKS: { id: Tab; tag: string; label: string; lead: string; color: string; soon?: boolean; owner?: boolean }[] = [
  { id: "profile", tag: "V1", label: "Profil", lead: "Ta photo, ta bannière et ce que les autres voient quand tu partages un édit.", color: "#ff6b3d" },
  { id: "contact", tag: "V2", label: "Email et téléphone", lead: "L'email sert à te connecter. Le téléphone sécurise ton compte.", color: "#3d7fd9" },
  { id: "notifs", tag: "A1", label: "Notifications", lead: "Comme une console de mixage : allume seulement ce qui mérite de te déranger.", color: "#2fbf71" },
  { id: "security", tag: "A2", label: "Sécurité", lead: "Mot de passe et appareils connectés.", color: "#ff3b30" },
  { id: "services", tag: "K1", label: "Services et clés", lead: "Réservé au propriétaire du site : ce qui est branché sur ton ordinateur (voix, IA, détourage).", color: "#e8b04a", owner: true },
  { id: "look", tag: "FX", label: "Apparence", lead: "Couleur, thème, taille et police : tout le site suit.", color: "#c2468f" },
  { id: "data", tag: "T1", label: "Données", lead: "Exporter tes projets ou supprimer ton compte.", color: "#7d828d", soon: true },
];

async function post(url: string, body: unknown) {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data: { error?: string; user?: User } = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Une erreur est survenue.");
  return data;
}

const calm = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

// Le titre se « décode » lettre par lettre à chaque changement de piste
function Scramble({ text }: { text: string }) {
  const [shown, setShown] = useState(text);
  useEffect(() => {
    if (calm()) return setShown(text);
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%";
    let f = 0;
    let raf = 0;
    const run = () => {
      setShown(text.split("").map((c, i) => (c === " " || i < f / 2 ? c : chars[Math.floor(Math.random() * chars.length)])).join(""));
      f++;
      if (f / 2 <= text.length) raf = requestAnimationFrame(run);
      else setShown(text);
    };
    run();
    return () => cancelAnimationFrame(raf);
  }, [text]);
  return <h2 className="ps-title" aria-label={text}><span aria-hidden="true">{shown}</span></h2>;
}

function useTimecode() {
  const [tc, setTc] = useState("00:00:00:00");
  useEffect(() => {
    const t0 = performance.now();
    const id = setInterval(() => {
      const t = (performance.now() - t0) / 1000;
      const p = (n: number) => String(Math.floor(n)).padStart(2, "0");
      setTc(`${p(t / 3600)}:${p((t / 60) % 60)}:${p(t % 60)}:${p((t * 30) % 30)}`);
    }, 1000 / 15);
    return () => clearInterval(id);
  }, []);
  return tc;
}

interface SettingsPageProps {
  user: User;
  onUserChange: (user: User) => void;
}

function SettingsPage({ user, onUserChange }: SettingsPageProps) {
  const [tab, setTab] = useState<Tab>("profile");
  const TRACKS = ALL_TRACKS.filter((t) => !t.owner || user.isOwner);
  const tc = useTimecode();
  const listRef = useRef<HTMLDivElement>(null);
  const [head, setHead] = useState(0);
  const track = TRACKS.find((t) => t.id === tab) ?? TRACKS[0];
  const index = TRACKS.indexOf(track);

  // La tête de lecture glisse jusqu'à la piste choisie
  useLayoutEffect(() => {
    const b = listRef.current?.querySelector<HTMLButtonElement>(`[data-id="${tab}"]`);
    if (b) setHead(b.offsetTop);
  }, [tab]);

  function onKey(e: React.KeyboardEvent) {
    if (!/Arrow(Up|Down|Left|Right)/.test(e.key)) return;
    e.preventDefault();
    const step = /Down|Right/.test(e.key) ? 1 : TRACKS.length - 1;
    let i = index;
    do i = (i + step) % TRACKS.length; while (TRACKS[i].soon);
    setTab(TRACKS[i].id);
    listRef.current?.querySelector<HTMLButtonElement>(`[data-id="${TRACKS[i].id}"]`)?.focus();
  }

  // Lueur qui suit la souris sur les cartes
  function spot(e: React.PointerEvent) {
    const c = (e.target as HTMLElement).closest<HTMLElement>(".st-card");
    if (!c) return;
    const r = c.getBoundingClientRect();
    c.style.setProperty("--x", `${e.clientX - r.left}px`);
    c.style.setProperty("--y", `${e.clientY - r.top}px`);
  }

  return (
    <div className="ps" onPointerMove={spot}>
      <header className={`ps-head${user.banner ? " has-banner" : ""}`}>
        <div className="ps-banner" style={user.banner ? { backgroundImage: `url(${user.banner})` } : undefined} aria-hidden="true" />
        <div className="ps-ring"><div>{user.avatar ? <img src={user.avatar} alt="" /> : user.name.trim().charAt(0).toUpperCase() || "?"}</div></div>
        <div>
          <div className="ps-mono"><i className="ps-rec" /> PARAMÈTRES · {tc}</div>
          <h1>Mes paramètres</h1>
          <div className="ps-mono">{user.name} · {user.email}</div>
        </div>
      </header>

      <div className="ps-grid">
        <aside className="ps-tracks" aria-label="Sections des paramètres">
          <div className="ps-ruler ps-mono"><span>00:00</span><span>00:10</span><span>00:20</span></div>
          <div className="ps-list" ref={listRef} role="tablist" aria-orientation="vertical" onKeyDown={onKey}>
            <div className="ps-head-play" style={{ transform: `translateY(${head}px)` }} />
            {TRACKS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                data-id={t.id}
                aria-selected={tab === t.id}
                tabIndex={tab === t.id ? 0 : -1}
                disabled={t.soon}
                className={`ps-trk${tab === t.id ? " on" : ""}`}
                style={{ "--c": t.color } as CSSProperties}
                onClick={() => setTab(t.id)}
              >
                <b>{t.tag}</b>
                <span className="ps-clip">
                  <svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[t.id]}</svg>
                  {t.label}
                  {t.soon && <em>BIENTÔT</em>}
                  {t.owner && <em>PROPRIO</em>}
                </span>
              </button>
            ))}
          </div>
          <div className="ps-foot ps-mono"><span>{TRACKS.length} PISTES</span><span>{track.tag} · 00:{String(index * 10).padStart(2, "0")}</span></div>
        </aside>

        <main className="ps-mon">
          <div className="ps-mon-bar ps-mono"><span>PARAMÈTRES / {track.label.toUpperCase()}</span><span>{tc}</span></div>
          <div className="ps-mon-body">
            <div className="ps-wipe" key={`w-${tab}`} />
            <div className="ps-pane" key={tab} role="tabpanel">
              <div>
                <Scramble text={track.label} />
                <p className="ps-lead">{track.lead}</p>
              </div>
              {tab === "profile" && <ProfileTab user={user} onUserChange={onUserChange} />}
              {tab === "contact" && <ContactTab user={user} onUserChange={onUserChange} />}
              {tab === "notifs" && <NotifsTab user={user} onUserChange={onUserChange} />}
              {tab === "security" && <SecurityTab />}
              {tab === "services" && user.isOwner && <ServicesTab />}
              {tab === "look" && (
                <>
                  <ColorTab userId={user.id} />
                  <InterfaceTab userId={user.id} />
                </>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

/* ---------- Barre d'enregistrement : « Rendu… % » puis « Enregistré ✓ » ---------- */
function SaveBar({ show, onCancel, onSave }: { show: boolean; onCancel: () => void; onSave: () => Promise<void> }) {
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [pct, setPct] = useState(0);
  const [error, setError] = useState("");
  const visible = show || state !== "idle";

  async function save() {
    setError("");
    setState("busy");
    setPct(8);
    const id = setInterval(() => setPct((p) => Math.min(90, p + 7)), 60);
    try {
      await onSave();
      clearInterval(id);
      setPct(100);
      setState("done");
      setTimeout(() => { setState("idle"); setPct(0); }, 1100);
    } catch (e) {
      clearInterval(id);
      setState("idle");
      setPct(0);
      setError(e instanceof Error ? e.message : "Erreur.");
    }
  }

  return (
    <div className={`ps-save${visible ? " on" : ""}`} role="region" aria-label="Modifications">
      <i className="ps-rec" />
      <span className="ps-save-msg">
        {state === "busy" ? `Rendu… ${pct} %` : state === "done" ? "Enregistré ✓" : error || "Modifications non enregistrées"}
      </span>
      <button type="button" className="st-ghost" disabled={state !== "idle"} onClick={() => { setError(""); onCancel(); }}>Annuler</button>
      <button type="button" className="st-primary" disabled={state !== "idle"} onClick={() => void save()}>Enregistrer</button>
      <span className="ps-save-bar" style={{ width: `${pct}%` }} />
    </div>
  );
}

/* ---------- Photo de profil et bannière ---------- */
// L'image est recadrée et réduite dans le navigateur avant l'envoi (rapide et léger)
function cropImage(file: File, w: number, h: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.max(w / img.width, h / img.height);
      const sw = w / scale;
      const sh = h / scale;
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      c.getContext("2d")!.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, w, h);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL("image/jpeg", 0.86));
    };
    img.onerror = () => reject(new Error("Cette image ne s'ouvre pas."));
    img.src = URL.createObjectURL(file);
  });
}

function PhotoCard({ user, onUserChange }: SettingsPageProps) {
  const [busy, setBusy] = useState<"" | "avatar" | "banner">("");
  const [error, setError] = useState("");

  async function upload(kind: "avatar" | "banner", file?: File) {
    if (!file) return;
    if (!/^image\//.test(file.type)) return setError("Choisis une image (JPG, PNG ou WebP).");
    setBusy(kind);
    setError("");
    try {
      const data = await cropImage(file, kind === "avatar" ? 320 : 1500, kind === "avatar" ? 320 : 500);
      const r = await post(`/api/account/image/${kind}`, { data });
      if (r.user) onUserChange(r.user);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur.");
    } finally {
      setBusy("");
    }
  }
  async function remove(kind: "avatar" | "banner") {
    setBusy(kind);
    setError("");
    try {
      const r = await post(`/api/account/image/${kind}`, { remove: true });
      if (r.user) onUserChange(r.user);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur.");
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="st-card">
      <h3>Photo et bannière <span className="ps-mono">JPG · PNG · WEBP</span></h3>
      <p className="st-help">La bannière s'affiche en haut de ton profil, la photo partout où ton nom apparaît.</p>
      <div className={`ps-cover${busy === "banner" ? " busy" : ""}`} style={user.banner ? { backgroundImage: `url(${user.banner})` } : undefined}>
        {!user.banner && <span className="ps-mono">AUCUNE BANNIÈRE · 1500 × 500</span>}
        <div className={`ps-pic${busy === "avatar" ? " busy" : ""}`}>
          {user.avatar ? <img src={user.avatar} alt="Ta photo de profil" /> : <span>{user.name.trim().charAt(0).toUpperCase() || "?"}</span>}
        </div>
      </div>
      <div className="ps-inline ps-pic-actions">
        <label className="st-ghost ps-file">
          {busy === "avatar" ? "Envoi…" : user.avatar ? "Changer la photo" : "Ajouter une photo"}
          <input type="file" accept="image/jpeg,image/png,image/webp" disabled={!!busy} onChange={(e) => { void upload("avatar", e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        <label className="st-ghost ps-file">
          {busy === "banner" ? "Envoi…" : user.banner ? "Changer la bannière" : "Ajouter une bannière"}
          <input type="file" accept="image/jpeg,image/png,image/webp" disabled={!!busy} onChange={(e) => { void upload("banner", e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {user.avatar && <button type="button" className="ps-textbtn" disabled={!!busy} onClick={() => void remove("avatar")}>Retirer la photo</button>}
        {user.banner && <button type="button" className="ps-textbtn" disabled={!!busy} onClick={() => void remove("banner")}>Retirer la bannière</button>}
      </div>
      {error && <p className="st-error">{error}</p>}
    </section>
  );
}

/* ---------- V1 Profil ---------- */
function ProfileTab({ user, onUserChange }: SettingsPageProps) {
  const [name, setName] = useState(user.name);
  const [tiktok, setTiktok] = useState(user.tiktok || "");
  const [bio, setBio] = useState(user.bio || "");
  const changed = name.trim() !== user.name || tiktok.trim() !== (user.tiktok || "") || bio.trim() !== (user.bio || "");
  const slug = (name.trim() || "pseudo").toLowerCase().replace(/[^a-z0-9._]/g, "");

  return (
    <>
      <PhotoCard user={user} onUserChange={onUserChange} />
      <section className="st-card">
        <h3>Identité</h3>
        <p className="st-help">Ton pseudo s'affiche dans le menu et sur tes exports.</p>
        <div className="ps-row2">
          <label className="st-field">
            <span>PSEUDO</span>
            <input value={name} maxLength={50} autoComplete="nickname" onChange={(e) => setName(e.target.value)} />
            <small className="ps-hint">viral.app/@{slug}</small>
          </label>
          <label className="st-field">
            <span>TIKTOK</span>
            <input value={tiktok} maxLength={30} placeholder="@ton.compte" autoComplete="off" onChange={(e) => setTiktok(e.target.value)} />
            <small className="ps-hint">Pour signer tes édits.</small>
          </label>
        </div>
        <label className="st-field">
          <span>BIO · {bio.length}/160</span>
          <textarea value={bio} maxLength={160} rows={3} placeholder="Édits anime et voitures légendaires, tous les jours sur TikTok." onChange={(e) => setBio(e.target.value)} />
        </label>
      </section>
      <SaveBar
        show={changed}
        onCancel={() => { setName(user.name); setTiktok(user.tiktok || ""); setBio(user.bio || ""); }}
        onSave={async () => {
          const data = await post("/api/account/profile", { name, tiktok, bio });
          if (data.user) {
            onUserChange(data.user);
            setName(data.user.name);
            setTiktok(data.user.tiktok || "");
            setBio(data.user.bio || "");
          }
        }}
      />
    </>
  );
}

/* ---------- V2 Email et téléphone ---------- */
const CODES = [["FR", "+33"], ["BE", "+32"], ["CH", "+41"], ["CA", "+1"], ["CM", "+237"], ["CI", "+225"], ["MA", "+212"], ["SN", "+221"]];

function ContactTab({ user, onUserChange }: SettingsPageProps) {
  return (
    <>
      <EmailCard user={user} onUserChange={onUserChange} />
      <PhoneCard user={user} onUserChange={onUserChange} />
    </>
  );
}

function useFlash() {
  const [flash, setFlash] = useState("");
  const show = (text: string) => { setFlash(text); setTimeout(() => setFlash(""), 2600); };
  return [flash, show] as const;
}

function EmailCard({ user, onUserChange }: SettingsPageProps) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [shake, setShake] = useState(0);
  const [flash, showFlash] = useFlash();

  async function confirm() {
    const v = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { setError("Cette adresse n'a pas l'air complète."); setShake((n) => n + 1); return; }
    if (v === user.email) { setError("C'est déjà ton adresse actuelle."); setShake((n) => n + 1); return; }
    setBusy(true);
    setError("");
    try {
      const data = await post("/api/account/profile", { email: v, password });
      if (data.user) onUserChange(data.user);
      setOpen(false);
      setEmail("");
      setPassword("");
      showFlash("Adresse changée ✓");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur.");
      setShake((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="st-card">
      <h3>
        <svg className="ps-i" viewBox="0 0 24 24" aria-hidden="true">{ICONS.contact}</svg>Adresse email
        <span className={`ps-badge${user.emailVerified === false ? " off" : ""}`}>{user.emailVerified === false ? "À VÉRIFIER" : "VÉRIFIÉE"}</span>
      </h3>
      <p className="st-help">Tu t'en sers pour te connecter. Pour la changer, on te demande ton mot de passe puis un code envoyé à la nouvelle adresse.</p>
      <div className="ps-value">
        <span className={flash ? "ps-pop" : ""}>{user.email}</span>
        {flash ? <span className="ps-ok">{flash}</span> : !open && <button type="button" className="st-ghost" onClick={() => setOpen(true)}>Changer</button>}
      </div>
      {open && (
        <div className="ps-flow" key={shake} data-shake={shake > 0 || undefined}>
          <div className="ps-row2">
            <label className="st-field">
              <span>NOUVELLE ADRESSE</span>
              <input type="email" value={email} autoFocus autoComplete="email" placeholder="nom@exemple.com" onChange={(e) => { setEmail(e.target.value); setError(""); }} />
            </label>
            <label className="st-field">
              <span>MOT DE PASSE</span>
              <input type="password" value={password} autoComplete="current-password" onChange={(e) => { setPassword(e.target.value); setError(""); }} onKeyDown={(e) => e.key === "Enter" && void confirm()} />
            </label>
          </div>
          {error && <p className="st-error">{error}</p>}
          <div className="st-actions">
            <button type="button" className="st-ghost" onClick={() => { setOpen(false); setError(""); setEmail(""); setPassword(""); }}>Annuler</button>
            <button type="button" className="st-primary" disabled={busy || !email || !password} onClick={() => void confirm()}>{busy ? "Vérification…" : "Changer l'adresse"}</button>
          </div>
        </div>
      )}
    </section>
  );
}

function PhoneCard({ user, onUserChange }: SettingsPageProps) {
  const [open, setOpen] = useState(false);
  const [cc, setCc] = useState(() => user.phone?.split(" ")[0] || "+33");
  const [num, setNum] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [shake, setShake] = useState(0);
  const [flash, showFlash] = useFlash();
  const has = Boolean(user.phone);

  async function send(phone: string) {
    setBusy(true);
    setError("");
    try {
      const data = await post("/api/account/profile", { phone, password });
      if (data.user) onUserChange(data.user);
      setOpen(false);
      setNum("");
      setPassword("");
      showFlash(phone ? "Numéro enregistré ✓" : "Numéro retiré");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur.");
      setShake((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }

  function save() {
    const d = num.replace(/\D/g, "").replace(/^0/, "");
    if (d.length < 7 || d.length > 12) { setError("Ce numéro semble incomplet."); setShake((n) => n + 1); return; }
    void send(`${cc} ${d.replace(/(\d)(?=(\d{2})+$)/g, "$1 ")}`);
  }

  return (
    <section className="st-card">
      <h3>
        <svg className="ps-i" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2" /><path d="M11 18h2" /></svg>Téléphone
        <span className={`ps-badge${has ? "" : " off"}`}>{has ? "ENREGISTRÉ" : "AUCUN"}</span>
      </h3>
      <p className="st-help">Pour récupérer ton compte si tu perds l'accès à ton email.</p>
      <div className="ps-value">
        <span className={`${has ? "" : "ps-dim"}${flash ? " ps-pop" : ""}`}>{user.phone || "— — — — —"}</span>
        {flash ? <span className="ps-ok">{flash}</span> : !open && <button type="button" className="st-ghost" onClick={() => setOpen(true)}>{has ? "Changer" : "Ajouter"}</button>}
      </div>
      {open && (
        <div className="ps-flow" key={shake} data-shake={shake > 0 || undefined}>
          <div className="ps-row2">
            <label className="st-field">
              <span>NUMÉRO</span>
              <div className="ps-tel">
                <select value={cc} aria-label="Indicatif" onChange={(e) => setCc(e.target.value)}>
                  {CODES.map(([c, n]) => <option key={c} value={n}>{c} {n}</option>)}
                </select>
                <input type="tel" value={num} autoFocus autoComplete="tel-national" placeholder="6 12 34 56 78" onChange={(e) => { setNum(e.target.value); setError(""); }} />
              </div>
            </label>
            <label className="st-field">
              <span>MOT DE PASSE</span>
              <input type="password" value={password} autoComplete="current-password" onChange={(e) => { setPassword(e.target.value); setError(""); }} onKeyDown={(e) => e.key === "Enter" && save()} />
            </label>
          </div>
          {error && <p className="st-error">{error}</p>}
          <div className="st-actions">
            {has && <button type="button" className="st-danger" disabled={busy || !password} onClick={() => void send("")}>Retirer le numéro</button>}
            <button type="button" className="st-ghost" onClick={() => { setOpen(false); setError(""); setNum(""); setPassword(""); }}>Annuler</button>
            <button type="button" className="st-primary" disabled={busy || !num || !password} onClick={save}>{busy ? "Vérification…" : "Enregistrer"}</button>
          </div>
        </div>
      )}
    </section>
  );
}

/* ---------- A1 Notifications : console de mixage ---------- */
const EVENTS: [string, string, string][] = [
  ["export", "Ton export est prêt", "La vidéo est rendue"],
  ["credits", "Peu de crédits", "Moins de 10 % restants"],
  ["styles", "Nouveau style d'édit", "Guts, motion lab…"],
  ["device", "Nouvel appareil connecté", "Recommandé"],
  ["tips", "Conseils TikTok", "Une fois par semaine"],
];
const CHANNELS: [string, string][] = [["EMAIL", "#3d7fd9"], ["TÉL.", "#ff6b3d"], ["SITE", "#2fbf71"]];
const PREFS_DEFAULT: NotifPrefs = {
  notifs: { export: [true, false, true], credits: [true, false, true], styles: [false, false, true], device: [true, true, true], tips: [false, false, false] },
  quiet: { on: true, from: 22, to: 8 },
  digest: "semaine",
};
const HOURS = Array.from({ length: 24 }, (_, h) => h);

function NotifsTab({ user, onUserChange }: SettingsPageProps) {
  const saved = user.prefs ?? PREFS_DEFAULT;
  const [p, setP] = useState<NotifPrefs>(saved);
  const changed = JSON.stringify(p) !== JSON.stringify(saved);
  const toggle = (e: string, k: number) =>
    setP((v) => ({ ...v, notifs: { ...v.notifs, [e]: (v.notifs[e] ?? [false, false, false]).map((x, i) => (i === k ? !x : x)) } }));

  return (
    <>
      <div className="ps-console">
        <div className="h ev">QUAND…</div>
        {CHANNELS.map(([c, col]) => <div key={c} className="h" style={{ "--c": col } as CSSProperties}><i />{c}</div>)}
        {EVENTS.map(([id, label, sub]) => (
          <div key={id} className="ps-console-row">
            <div className="ev">{label}<span>{sub}</span></div>
            {CHANNELS.map(([c, col], k) => (
              <div key={c}>
                <button
                  type="button"
                  role="switch"
                  className="ps-led"
                  aria-checked={Boolean(p.notifs[id]?.[k])}
                  aria-label={`${label} : ${c.toLowerCase()}`}
                  style={{ "--c": col } as CSSProperties}
                  onClick={() => toggle(id, k)}
                />
              </div>
            ))}
          </div>
        ))}
      </div>

      <section className="st-card">
        <h3>
          Ne pas déranger
          {p.quiet.on && <span className="ps-meter" aria-hidden="true">{[0.2, 0.5, 0.1, 0.7, 0.3].map((d) => <i key={d} style={{ animationDelay: `-${d}s` }} />)}</span>}
        </h3>
        <p className="st-help">Rien sur le téléphone pendant ces heures.</p>
        <div className="ps-inline">
          <label className="ps-sw">
            <input type="checkbox" checked={p.quiet.on} aria-label="Ne pas déranger" onChange={(e) => setP((v) => ({ ...v, quiet: { ...v.quiet, on: e.target.checked } }))} />
            <span />
          </label>
          <span className="ps-mono">DE</span>
          <select value={p.quiet.from} aria-label="Début" onChange={(e) => setP((v) => ({ ...v, quiet: { ...v.quiet, from: +e.target.value } }))}>
            {HOURS.map((h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}
          </select>
          <span className="ps-mono">À</span>
          <select value={p.quiet.to} aria-label="Fin" onChange={(e) => setP((v) => ({ ...v, quiet: { ...v.quiet, to: +e.target.value } }))}>
            {HOURS.map((h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}
          </select>
        </div>
      </section>

      <section className="st-card">
        <h3>Résumé par email</h3>
        <p className="st-help">Tes stats et les nouveaux styles d'édit.</p>
        <select className="ps-select" value={p.digest} aria-label="Résumé par email" onChange={(e) => setP((v) => ({ ...v, digest: e.target.value as NotifPrefs["digest"] }))}>
          <option value="semaine">Chaque semaine</option>
          <option value="mois">Chaque mois</option>
          <option value="jamais">Jamais</option>
        </select>
      </section>

      <SaveBar
        show={changed}
        onCancel={() => setP(saved)}
        onSave={async () => {
          const data = await post("/api/account/prefs", p);
          if (data.user) onUserChange(data.user);
        }}
      />
    </>
  );
}

/* ---------- A2 Sécurité ---------- */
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
      setMessage({ ok: true, text: "Mot de passe changé. Tes autres appareils ont été déconnectés." });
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
      setOthers({ ok: true, text: "Tous tes autres appareils sont déconnectés. Celui-ci reste connecté." });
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
            Déconnecter mes autres appareils
          </button>
        </div>
      </section>
    </>
  );
}

/* ---------- K1 Services et clés ---------- */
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
            {loading ? "Vérification…" : "Vérifier"}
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
          <h3>Crédits ElevenLabs</h3>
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
