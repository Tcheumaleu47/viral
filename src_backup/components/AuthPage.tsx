import { useState } from "react";
import type { User } from "../types";

interface AuthPageProps {
  onAuth: (user: User) => void;
}

function AuthPage({ onAuth }: AuthPageProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const isRegister = mode === "register";

  function switchMode() {
    setMode(isRegister ? "login" : "register");
    setError("");
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch(isRegister ? "/api/register" : "/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Une erreur est survenue.");
        return;
      }
      onAuth(data.user);
    } catch {
      setError("Le serveur ne répond pas. Lance « npm run server » dans un second terminal.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="logo auth-logo">
          <span>V</span>
          <h2>VisionViral</h2>
        </div>

        <h1>{isRegister ? "Crée ton compte" : "Content de te revoir"}</h1>
        <p className="auth-subtitle">
          {isRegister
            ? "Rejoins le studio et crée tes vidéos."
            : "Connecte-toi pour retrouver tes projets."}
        </p>

        <form onSubmit={handleSubmit}>
          {isRegister && (
            <>
              <label htmlFor="auth-name">Prénom ou pseudo</label>
              <input
                id="auth-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                required
              />
            </>
          )}

          <label htmlFor="auth-email">Email</label>
          <input
            id="auth-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />

          <label htmlFor="auth-password">Mot de passe</label>
          <input
            id="auth-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={isRegister ? "new-password" : "current-password"}
            minLength={isRegister ? 8 : undefined}
            required
          />
          {isRegister && <small className="auth-hint">8 caractères minimum.</small>}

          {error && <p className="message error-message">{error}</p>}

          <button className="auth-submit" type="submit" disabled={loading}>
            {loading ? "Patiente…" : isRegister ? "Créer mon compte" : "Se connecter"}
          </button>
        </form>

        <p className="auth-switch">
          {isRegister ? "Tu as déjà un compte ?" : "Pas encore de compte ?"}{" "}
          <button type="button" onClick={switchMode}>
            {isRegister ? "Se connecter" : "S'inscrire"}
          </button>
        </p>
      </div>
    </div>
  );
}

export default AuthPage;
