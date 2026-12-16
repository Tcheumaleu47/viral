import { useCallback, useEffect, useState } from "react";
import Studio from "./components/Studio";
import AuthPage from "./components/AuthPage";
import type { Page, Project, ProjectDraft, User } from "./types";
import "./App.css";

const STORAGE_KEY = "visionviral-projects";
const WORDS_PER_MINUTE = 150;

const menu: { name: Page; icon: string }[] = [
  { name: "Dashboard", icon: "🏠" },
  { name: "Studio", icon: "🎬" },
  { name: "Mes projets", icon: "📁" },
  { name: "Paramètres", icon: "⚙️" },
];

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

interface WorkspaceProps {
  user: User;
  onLogout: () => void;
}

function Workspace({ user, onLogout }: WorkspaceProps) {
  // Chaque compte a ses propres projets
  const storageKey = `${STORAGE_KEY}-${user.id}`;
  const [activePage, setActivePage] = useState<Page>("Dashboard");
  const [projects, setProjects] = useState<Project[]>(() => loadProjects(storageKey));
  const [projectToLoad, setProjectToLoad] = useState<Project | null>(null);

  // Sauvegarde automatique dans le navigateur
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(projects));
    } catch {
      // stockage plein ou indisponible : on ignore
    }
  }, [projects, storageKey]);

  function saveProject(draft: ProjectDraft) {
    setProjects((current) => {
      if (draft.id && current.some((p) => p.id === draft.id)) {
        return current.map((p) => (p.id === draft.id ? { ...p, ...draft, id: p.id } : p));
      }
      const newProject: Project = {
        ...draft,
        id: crypto.randomUUID(),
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
    setActivePage("Studio");
  }

  const handleLoaded = useCallback(() => setProjectToLoad(null), []);

  const totalWords = projects.reduce((sum, p) => sum + countWords(p.script), 0);
  const totalSeconds = projects.reduce(
    (sum, p) => sum + (countWords(p.script) / WORDS_PER_MINUTE) * 60 / p.rate,
    0
  );
  const totalMinutes = Math.round(totalSeconds / 60);

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="logo">
          <span>V</span>
          <h2>VisionViral</h2>
        </div>

        <p className="menu-label">MENU PRINCIPAL</p>

        <nav>
          {menu.map((item) => (
            <button
              key={item.name}
              className={activePage === item.name ? "nav-item active" : "nav-item"}
              onClick={() => setActivePage(item.name)}
              title={item.name}
            >
              <span className="nav-icon">{item.icon}</span>
              <span className="nav-label">{item.name}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <p>VISIONVIRAL STUDIO</p>
          <span>Version 1.1</span>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <p className="breadcrumb">ESPACE DE CRÉATION</p>
            <h1>{activePage}</h1>
          </div>

          <div className="profile">
            <span>👤</span>
            <div>
              <strong>{user.name}</strong>
              <small>{user.email}</small>
            </div>
            <button className="logout-button" onClick={onLogout}>
              Déconnexion
            </button>
          </div>
        </header>

        {activePage === "Dashboard" && (
          <section className="dashboard">
            <div className="welcome">
              <div>
                <span className="badge">✦ TON STUDIO CRÉATIF</span>
                <h2>Donne vie à tes idées.</h2>
                <p>Crée des vidéos captivantes pour TikTok, Instagram et YouTube.</p>
                <button className="create-button" onClick={() => setActivePage("Studio")}>
                  + Créer une vidéo
                </button>
              </div>
              <div className="welcome-icon">🎥</div>
            </div>

            <div className="section-heading">
              <h2>Vue d'ensemble</h2>
              <span>Ton activité</span>
            </div>

            <div className="stats">
              <div className="stat-card">
                <span>📂</span>
                <p>Projets sauvegardés</p>
                <h3>{projects.length}</h3>
              </div>
              <div className="stat-card">
                <span>📝</span>
                <p>Mots écrits</p>
                <h3>{totalWords}</h3>
              </div>
              <div className="stat-card">
                <span>⏱️</span>
                <p>Durée de narration</p>
                <h3>{totalMinutes} min</h3>
              </div>
            </div>

            <div className="section-heading recent-heading">
              <h2>Projets récents</h2>
              <span>Les dernières créations</span>
            </div>

            {projects.length === 0 ? (
              <div className="empty-projects">
                <div>🎞️</div>
                <h3>Aucun projet pour le moment</h3>
                <p>Ton prochain contenu viral commence ici.</p>
                <button onClick={() => setActivePage("Studio")}>Commencer maintenant</button>
              </div>
            ) : (
              <div className="projects-grid">
                {projects.slice(0, 3).map((project) => (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    onOpen={openProject}
                    onDelete={deleteProject}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {/* Studio reste monté pour ne pas perdre le script et le média en changeant de page */}
        <div style={{ display: activePage === "Studio" ? "block" : "none" }}>
          <Studio
            active={activePage === "Studio"}
            projectToLoad={projectToLoad}
            onLoaded={handleLoaded}
            onSave={saveProject}
          />
        </div>

        {activePage === "Mes projets" && (
          <section className="dashboard">
            {projects.length === 0 ? (
              <div className="empty-projects">
                <div>📁</div>
                <h3>Aucun projet sauvegardé</h3>
                <p>Écris un script dans le Studio puis sauvegarde-le pour le retrouver ici.</p>
                <button onClick={() => setActivePage("Studio")}>Ouvrir le Studio</button>
              </div>
            ) : (
              <div className="projects-grid">
                {projects.map((project) => (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    onOpen={openProject}
                    onDelete={deleteProject}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {activePage === "Paramètres" && (
          <section className="placeholder">
            <div>🚧</div>
            <h2>{activePage}</h2>
            <p>Cette fonctionnalité sera développée prochainement.</p>
            <button onClick={() => setActivePage("Dashboard")}>Retour au Dashboard</button>
          </section>
        )}
      </main>
    </div>
  );
}

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);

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
  if (!user) return <AuthPage onAuth={setUser} />;

  return <Workspace key={user.id} user={user} onLogout={handleLogout} />;
}

interface ProjectCardProps {
  project: Project;
  onOpen: (project: Project) => void;
  onDelete: (id: string) => void;
}

function ProjectCard({ project, onOpen, onDelete }: ProjectCardProps) {
  return (
    <article className="project-card">
      <div className="project-meta">
        <span className="project-platform">{project.platform}</span>
        <span>{formatDate(project.createdAt)}</span>
      </div>
      <h3>{project.title}</h3>
      <p>{project.script}</p>
      <small>{countWords(project.script)} mots</small>
      <div className="project-actions">
        <button onClick={() => onOpen(project)}>Ouvrir</button>
        <button className="danger" onClick={() => onDelete(project.id)}>
          Supprimer
        </button>
      </div>
    </article>
  );
}

export default App;
