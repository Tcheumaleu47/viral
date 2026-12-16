import { useEffect, useMemo, useRef, useState } from "react";
import type { Platform } from "../../types";
import { LEVELS, analyzeScript } from "./scriptAnalysis";
import { formatDuration } from "./shared";
import "./scriptReview.css";

interface ScriptReviewProps {
  script: string;
  platform: Platform;
  rate: number;
  onUse: (script: string) => void; // remplace le script par la version proposée
  onContinue: () => void; // l'utilisateur garde son texte et passe à l'étape suivante
  onClose: () => void; // l'utilisateur veut modifier lui-même
}

function ScriptReview({ script, platform, rate, onUse, onContinue, onClose }: ScriptReviewProps) {
  const analysis = useMemo(() => analyzeScript(script, platform, rate), [script, platform, rate]);
  const level = LEVELS[analysis.level];

  const [proposal, setProposal] = useState("");
  const [proposalFor, setProposalFor] = useState(""); // le script pour lequel la proposition a été faite
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const boxRef = useRef<HTMLDivElement | null>(null);

  const proposalAnalysis = useMemo(() => (proposal ? analyzeScript(proposal, platform, rate) : null), [proposal, platform, rate]);

  // Le panneau apparaît : on le montre à l'écran
  useEffect(() => {
    boxRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  async function propose() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/improve-script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          script,
          platform,
          rate,
          tips: analysis.checks.filter((c) => !c.ok && c.tip).map((c) => c.tip),
        }),
      });
      const data: { script?: string; error?: string } = await response.json().catch(() => ({}));
      if (!response.ok || !data.script) {
        setError(data.error || "Impossible de proposer une meilleure version.");
        return;
      }
      setProposal(data.script);
      setProposalFor(script);
    } catch {
      setError("Le serveur ne répond pas. Lance « npm run server » dans un second terminal.");
    } finally {
      setLoading(false);
    }
  }

  // Proposition automatique quand le script n'est pas excellent
  const autoAsked = useRef(false);
  useEffect(() => {
    if (autoAsked.current || analysis.level === "excellent") return;
    autoAsked.current = true;
    void propose();
  }, [analysis.level]); // une seule fois, à l'ouverture

  const stale = proposal && proposalFor !== script;

  return (
    <div className="sr" ref={boxRef} style={{ ["--sr-color" as string]: level.color }}>
      <div className="sr-head">
        <div className="sr-gauge" style={{ ["--sr-score" as string]: String(analysis.score) }}>
          <span>{analysis.score}</span>
          <small>/100</small>
        </div>
        <div>
          <p className="sr-kicker">Analyse de ton script</p>
          <h3 className="sr-level">
            {level.emoji} {level.label}
          </h3>
          <p className="sr-sub">
            {analysis.level === "excellent"
              ? "Ton script est prêt pour une vidéo virale."
              : analysis.level === "good"
                ? "Ton script est bon, quelques détails peuvent encore l'améliorer."
                : analysis.level === "medium"
                  ? "Ton script peut marcher, mais il perd sûrement des spectateurs."
                  : "Ton script risque de faire fuir les spectateurs dès les premières secondes."}
          </p>
        </div>
      </div>

      <ul className="sr-checks">
        {analysis.checks.map((c) => (
          <li key={c.label} className={c.ok ? "ok" : c.points / c.max >= 0.5 ? "mid" : "ko"}>
            <span className="sr-dot">{c.ok ? "✓" : c.points / c.max >= 0.5 ? "!" : "✕"}</span>
            <div>
              <strong>
                {c.label} <em>{c.points}/{c.max}</em>
              </strong>
              {!c.ok && c.tip && <p>{c.tip}</p>}
            </div>
          </li>
        ))}
      </ul>

      <div className="sr-proposal">
        <div className="sr-proposal-head">
          <h4>✨ Version améliorée proposée</h4>
          {proposalAnalysis && (
            <span className="sr-badge" style={{ background: LEVELS[proposalAnalysis.level].color }}>
              {proposalAnalysis.score}/100 · {LEVELS[proposalAnalysis.level].label} · ≈ {formatDuration(proposalAnalysis.seconds)}
            </span>
          )}
        </div>

        {loading && <p className="sr-loading">L'IA réécrit ton script… <span className="sr-spin" /></p>}
        {error && <p className="message error-message">{error}</p>}
        {!loading && !proposal && !error && (
          <button type="button" className="step-action" onClick={propose}>
            ✨ Proposer une meilleure version
          </button>
        )}
        {proposal && !loading && (
          <>
            <textarea className="sr-text" rows={9} value={proposal} onChange={(e) => setProposal(e.target.value)} />
            {stale && <p className="sr-note">Tu as modifié ton texte depuis cette proposition.</p>}
            <div className="sr-actions-inline">
              <button type="button" className="step-action" onClick={() => onUse(proposal)}>
                ✅ Utiliser cette version
              </button>
              <button type="button" className="sr-ghost" onClick={propose}>
                🔄 Une autre proposition
              </button>
            </div>
          </>
        )}
      </div>

      <div className="sr-actions">
        <button type="button" className="sr-ghost" onClick={onClose}>
          ✏️ Modifier mon texte moi-même
        </button>
        <button type="button" className="sr-continue" onClick={onContinue}>
          Continuer avec mon texte →
        </button>
      </div>
    </div>
  );
}

export default ScriptReview;