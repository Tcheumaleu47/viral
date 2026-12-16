import os
p = os.path.expanduser("~/viral/src/components/CreateFlow.tsx")
s = open(p, encoding="utf-8").read()
changes = [
    # 1. Les règles de chaque étape
    ('''  function goTo(next: Stage) {''',
     '''  // Ce qui manque dans une étape ("" = l'étape est bonne)
  function problem(step: Stage): string {
    const narrated = mode !== "none";
    if (step === "script" && narrated) {
      const words = script.trim().split(/\\s+/).filter((w) => /[\\p{L}\\p{N}]/u.test(w)).length;
      if (words < 3) return "Écris au moins une phrase (3 mots minimum), ou choisis « Sans texte ».";
    }
    if (step === "voice" && narrated && !voiceURI) return "Choisis une voix avant de continuer.";
    if (step === "audio" && audio.sound === "file" && !audio.file) return "Importe ta musique, ou choisis une autre option de son.";
    if (step === "media") {
      const count = media.filter((m) => m.kind === "image").length;
      if (count < 5) return `Ajoute au moins 5 images : il en manque ${5 - count}.`;
    }
    if (step === "scenes") {
      const words = narrated ? script.trim().split(/\\s+/).filter(Boolean).length : 0;
      const total = narrated ? Math.max(3, ((words / 150) * 60) / rate + 1) : 30;
      const opening = (["hook", "develop", "highlight"] as const).reduce((sum, k) => sum + (plan[k].on ? plan[k].seconds : 0), 0);
      if (opening >= total - 1) return "Tes scènes d'ouverture sont plus longues que la vidéo : raccourcis-les ou désactives-en une.";
    }
    return "";
  }

  function goTo(next: Stage) {'''),
    # 2. On n'avance pas tant qu'une étape d'avant n'est pas bonne
    ('''    if (target > scriptIndex && mode !== "none" && !script.trim()) {
      setNotice("Écris ou génère ton texte, ou choisis « Sans texte », avant de continuer.");
      setStage("script");
      setReached((current) => Math.max(current, scriptIndex));
      window.scrollTo({ top: 0 });
      return;
    }''',
     '''    for (let i = 0; i < target; i++) {
      const issue = problem(STEPS[i].stage);
      if (issue) {
        // On reste (ou on revient) sur l'étape à corriger : le message s'affiche en bas
        setNotice("");
        if (STEPS[i].stage !== stage) window.scrollTo({ top: 0 });
        setStage(STEPS[i].stage);
        setReached((current) => Math.max(current, i));
        return;
      }
    }'''),
    # 3. Barre d'étapes : ✓ quand c'est bon, ● orange quand il manque quelque chose
    ('''                <span className="wizard-bar" />
                {step.label}''',
     '''                <span className="wizard-bar" />
                {step.label}
                {index <= reached && index !== stepIndex && step.stage !== "type" && (
                  <span style={{ marginLeft: 4, color: problem(step.stage) ? "#ffb454" : "#35d6b0" }}>{problem(step.stage) ? "●" : "✓"}</span>
                )}'''),
    # 4. Bouton « Étape suivante » grisé et message en direct
    ('''              <button className="primary" onClick={nextStage}>''',
     '''              <button className="primary" onClick={nextStage} aria-disabled={Boolean(problem(stage))} style={problem(stage) ? { opacity: 0.45, cursor: "not-allowed" } : undefined}>'''),
    ('''      {notice && (''',
     '''      {stage !== "type" && problem(stage) && (
        <p className="wizard-notice warn">🟠 {problem(stage)}</p>
      )}

      {notice && ('''),
]
if "function problem(" in s:
    print("Déjà installé, rien à faire.")
else:
    missing = [i + 1 for i, (old, _) in enumerate(changes) if s.count(old) != 1]
    if missing:
        print("ERREUR : code attendu introuvable (morceaux", missing, "). Rien n'a été modifié.")
    else:
        for old, new in changes:
            s = s.replace(old, new)
        open(p, "w", encoding="utf-8").write(s)
        print("OK : on n'avance plus tant que l'étape n'est pas bonne.")