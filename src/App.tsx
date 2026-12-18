import { useCallback, useEffect, useState } from "react";
import CreateFlow from "./components/CreateFlow";
import AuthPage from "./components/AuthPage";
import VerifyEmail from "./components/VerifyEmail";
import SideMenu from "./components/SideMenu";
import { APPEARANCE_DEFAULT, applyAppearance, loadAppearance } from "./appearance";
import SettingsPage from "./components/SettingsPage";
import Showreel, { IntroReel, StatsRow } from "./components/Showreel";
import type { Page, Project, ProjectDraft, User } from "./types";
import "./App.css";
import "./kreaviral.css";

const STORAGE_KEY = "visionviral-projects";
const WORDS_PER_MINUTE = 150;


function loadProjects(storageKey: string): Project[] {
  try {
    const raw = localStorage.getItem(storageKey);
    return raw ? (JSON.parse(raw) as Project[]) : [];
  } catch {
    return [];
  }
}

function countWords(text: string) {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

function formatDate(timestamp: number) {
  return new Date(timestamp).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function BrandLogo() {
  return (
    <span className="kv-logo">
      <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="#ff6b3d" />
        <path d="M8 10l8 13 8-13" fill="none" stroke="#14100e" strokeWidth="4" />
      </svg>
      <span className="kv-logo-text">Viral</span>
    </span>
  );
}

interface WorkspaceProps {
  user: User;
  intro: boolean;
  onIntroDone: () => void;
  onLogout: () => void;
  onUserChange: (user: User) => void;
}

function Workspace({ user, intro, onIntroDone, onLogout, onUserChange }: WorkspaceProps) {
  // Chaque compte a ses propres projets
  const storageKey = `${STORAGE_KEY}-${user.id}`;
  const pageKey = `viral-page-${user.id}`;

  // Couleur et interface choisies dans « Mes paramètres » (remises par défaut à la déconnexion)
  useEffect(() => {
    applyAppearance(loadAppearance(user.id));
    return () => applyAppearance(APPEARANCE_DEFAULT);
  }, [user.id]);
  const [activePage, setActivePage] = useState<Page>(() => {
    try {
      const page = localStorage.getItem(pageKey);
      return page === "Studio" || page === "Mes projets" || page === "Paramètres" ? page : "Dashboard";
    } catch {
      return "Dashboard";
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(pageKey, activePage);
    } catch {
      // stockage bloqué
    }
  }, [pageKey, activePage]);
  const [projects, setProjects] = useState<Project[]>(() => loadProjects(storageKey));
  const [projectToLoad, setProjectToLoad] = useState<Project | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  // Sauvegarde automatique dans le navigateur
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(projects));
    } catch {
      // stockage plein ou indisponible : on ignore
    }
  }, [projects, storageKey]);

  // Fermer le menu avec la touche Échap
  useEffect(() => {
    if (!menuOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  // Chaque clic sur « Créer une vidéo » ramène au choix du type de projet
  const [createKey, setCreateKey] = useState(0);

  function goTo(page: Page) {
    if (page === "Studio") setCreateKey((k) => k + 1);
    setActivePage(page);
    setMenuOpen(false);
    window.scrollTo({ top: 0 });
  }

  function saveProject(draft: ProjectDraft) {
    setProjects((current) => {
      if (draft.id && current.some((p) => p.id === draft.id)) {
        return current.map((p) => (p.id === draft.id ? { ...p, ...draft, id: p.id } : p));
      }
      const newProject: Project = {
        ...draft,
        id: draft.id ?? crypto.randomUUID(),
        createdAt: Date.now(),
      };
      return [newProject, ...current];
    });
  }

  function deleteProject(id: string) {
    if (window.confirm("Supprimer ce projet ?")) {
      setProjects((current) => current.filter((p) => p.id !== id));
    }
  }

  function openProject(project: Project) {
    setProjectToLoad(project);
    // Ouvrir un projet de « Mes vidéos » : on va directement dedans (pas au choix du type)
    setActivePage("Studio");
    setMenuOpen(false);
    window.scrollTo({ top: 0 });
  }

  const handleLoaded = useCallback(() => setProjectToLoad(null), []);

  const narrated = projects.filter((p) => p.scriptMode !== "none");
  const totalWords = narrated.reduce((sum, p) => sum + countWords(p.script), 0);
  const totalSeconds = narrated.reduce(
    (sum, p) => sum + (countWords(p.script) / WORDS_PER_MINUTE) * 60 / p.rate,
    0
  );
  const totalMinutes = Math.round(totalSeconds / 60);
  return (
    <div className="kv-app">
      {intro && <IntroReel onDone={onIntroDone} />}
      <header className="kv-header">
        <button
          className="kv-burger"
          aria-label="Ouvrir le menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(true)}
        >
          <span />
          <span />
          <span />
        </button>

        <button className="kv-brand" onClick={() => goTo("Dashboard")} aria-label="Accueil">
          <BrandLogo />
        </button>

        <div className="kv-credits" title="Les crédits arrivent bientôt">
          <span aria-hidden="true">🪙</span> 0 crédits
        </div>
      </header>
      <SideMenu open={menuOpen} onClose={() => setMenuOpen(false)} active={activePage} onNavigate={goTo} user={user} onLogout={onLogout} logo={<BrandLogo />} />


      <main className="kv-main">
        {activePage === "Dashboard" && (
          <>
            <Showreel />

            <section className="kv-banner">
              <div>
                <span className="kv-eyebrow">STUDIO</span>
                <h1>Prêt pour la prochaine vidéo ?</h1>
                <p>Crée tes vidéos et retrouve tes derniers projets ici.</p>
              </div>
              <button className="kv-primary" onClick={() => goTo("Studio")}>
                Nouvelle création →
              </button>
            </section>

            <StatsRow />

            <section className="kv-cards">
              <article className="kv-card">
                <h2 className="kv-card-title">✦ Tes crédits</h2>
                <p className="kv-big">
                  0 <span>crédits</span>
                </p>
                <span className="kv-soon">Bientôt disponible</span>
              </article>

              <article className="kv-card">
                <h2 className="kv-card-title">👑 Abonnement</h2>
                <p className="kv-medium">Aucun abonnement</p>
                <span className="kv-soon">Bientôt disponible</span>
              </article>

              <article className="kv-card">
                <h2 className="kv-card-title">🎞️ Projets créés</h2>
                <p className="kv-big">{projects.length}</p>
                <p className="kv-card-note">
                  {totalWords} mots · {totalMinutes} min de narration
                </p>
                <button className="kv-link" onClick={() => goTo("Mes projets")}>
                  Voir mes projets
                </button>
              </article>
            </section>

            <div className="kv-section-head">
              <h2>Projets récents</h2>
              {projects.length > 0 && (
                <button className="kv-link" onClick={() => goTo("Mes projets")}>
                  Voir tous mes projets →
                </button>
              )}
            </div>

            {projects.length === 0 ? (
              <div className="kv-empty">
                <div aria-hidden="true">🎞️</div>
                <h3>Aucun projet pour le moment</h3>
                <p>Ton prochain contenu viral commence ici.</p>
                <button className="kv-secondary" onClick={() => goTo("Studio")}>
                  Commencer maintenant
                </button>
              </div>
            ) : (
              <div className="kv-video-grid">
                {projects.slice(0, 4).map((project) => (
                  <VideoCard
                    key={project.id}
                    project={project}
                    onOpen={openProject}
                    onDelete={deleteProject}
                  />
                ))}
              </div>
            )}

            <section className="kv-shortcuts">
              <article className="kv-shortcut">
                <h3>🎬 Studio Vidéo</h3>
                <p>Écris ton script, choisis une voix et monte ta vidéo.</p>
                <button className="kv-secondary" onClick={() => goTo("Studio")}>
                  Ouvrir le studio →
                </button>
              </article>

              <article className="kv-shortcut">
                <h3>📁 Mes projets</h3>
                <p>Retrouve et modifie tous tes projets sauvegardés.</p>
                <button className="kv-secondary" onClick={() => goTo("Mes projets")}>
                  Voir mes projets →
                </button>
              </article>

              <article className="kv-shortcut">
                <h3>🔗 Comptes connectés</h3>
                <p>TikTok, Instagram et Facebook pour publier directement.</p>
                <span className="kv-soon">Bientôt disponible</span>
              </article>
            </section>
          </>
        )}
        {/* Studio reste monté pour ne pas perdre le script et le média en changeant de page */}
        <div style={{ display: activePage === "Studio" ? "block" : "none" }}>
          <CreateFlow
            userId={user.id}
            active={activePage === "Studio"}
            projectToLoad={projectToLoad}
            onLoaded={handleLoaded}
            onSave={saveProject}
            createKey={createKey}
          />
        </div>

        {activePage === "Mes projets" && (
          <>
            <div className="kv-page-head">
              <h1>Mes projets</h1>
              <p>Tous tes scripts sauvegardés.</p>
            </div>

            {projects.length === 0 ? (
              <div className="kv-empty">
                <div aria-hidden="true">📁</div>
                <h3>Aucun projet sauvegardé</h3>
                <p>Écris un script dans le Studio puis sauvegarde-le pour le retrouver ici.</p>
                <button className="kv-secondary" onClick={() => goTo("Studio")}>
                  Ouvrir le Studio
                </button>
              </div>
            ) : (
              <div className="kv-video-grid">
                {projects.map((project) => (
                  <VideoCard
                    key={project.id}
                    project={project}
                    onOpen={openProject}
                    onDelete={deleteProject}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {activePage === "Paramètres" && <SettingsPage user={user} onUserChange={onUserChange} />}
      </main>
    </div>
  );
}

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  // Intro vidéo : juste après l'inscription ou la connexion (et une fois par session au retour sur le site)
  const [intro, setIntro] = useState(() => { try { return !sessionStorage.getItem("viral-intro-vu"); } catch { return false; } });
  const introDone = useCallback(() => { setIntro(false); try { sessionStorage.setItem("viral-intro-vu", "1"); } catch { /* rien */ } }, []);

  // Au chargement : on regarde si une session existe déjà
  useEffect(() => {
    fetch("/api/me")
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => setUser(data?.user ?? null))
      .catch(() => setUser(null))
      .finally(() => setChecking(false));
  }, []);

  async function handleLogout() {
    try {
      await fetch("/api/logout", { method: "POST" });
    } catch {
      // on déconnecte quand même côté interface
    }
    setUser(null);
  }

  if (checking) return <div className="auth-loading">Chargement…</div>;
  if (!user) return <AuthPage onAuth={(u) => { setIntro(true); setUser(u); }} />;

  // Compte pas encore vérifié : on demande d'abord le code reçu par email
  if (user.emailVerified === false) return <VerifyEmail user={user} onUserChange={setUser} onLogout={handleLogout} />;

  return <Workspace key={user.id} user={user} intro={intro} onIntroDone={introDone} onLogout={handleLogout} onUserChange={setUser} />;
}

interface VideoCardProps {
  project: Project;
  onOpen: (project: Project) => void;
  onDelete: (id: string) => void;
}

function VideoCard({ project, onOpen, onDelete }: VideoCardProps) {
  return (
    <article className="kv-video-card">
      <button
        className="kv-thumb"
        onClick={() => onOpen(project)}
        aria-label={`Ouvrir ${project.title}`}
      >
        <span className="kv-thumb-icon" aria-hidden="true">
          🎬
        </span>
        <span className="kv-thumb-platform">{project.platform}</span>
      </button>

      <h3 title={project.title}>{project.title}</h3>
      <p className="kv-video-excerpt">
        {project.scriptMode === "none" ? "Vidéo sans narration" : project.script}
      </p>

      <div className="kv-video-meta">
        <span>{formatDate(project.createdAt)}</span>
        <span className="kv-badge">
          {project.scriptMode === "none" ? "Sans texte" : "Script prêt"}
        </span>
      </div>

      <div className="kv-video-actions">
        <button onClick={() => onOpen(project)}>Ouvrir</button>
        <button className="danger" onClick={() => onDelete(project.id)}>
          Supprimer
        </button>
      </div>
    </article>
  );
}

export default App;
