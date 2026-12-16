import { useEffect, useRef, useState } from "react";
import StoryStudio from "./story/StoryStudio";
import FightStudio from "./fight/FightStudio";
import SubsStudio from "./subs/SubsStudio";
import ScriptStep from "./steps/ScriptStep";
import ScriptReview from "./steps/ScriptReview";
import VoiceStep from "./steps/VoiceStep";
import ImagesStep, { IMAGE_DEFAULTS } from "./steps/ImagesStep";
import type { ImageSettings } from "./steps/ImagesStep";
import ScenesStep, { PLAN_DEFAULTS } from "./steps/ScenesStep";
import type { ScenePlan } from "./steps/ScenesStep";
import MontageRecap from "./steps/MontageRecap";
import VideoPreview from "./steps/VideoPreview";
import TypeStep from "./steps/TypeStep";
import FormatStep from "./steps/FormatStep";
import SubtitleStep from "./steps/SubtitleStep";
import GenerateVideo from "./steps/GenerateVideo";
import MusicStep, { AUDIO_DEFAULTS } from "./steps/MusicStep";
import type { AudioSettings } from "./steps/MusicStep";
import { SUBTITLE_DEFAULTS } from "./steps/SubtitleStep";
import type { SubtitleSettings } from "./steps/SubtitleStep";
import type { ScriptMode } from "./steps/shared";
import type { Format, MediaItem, Platform, Project, ProjectDraft, TimelineItem } from "../types";
import { clearFlow, deleteFile, getFile, loadFlow, putFile, saveFlow } from "./steps/flowStore";
import "./CreateFlow.css";
import "./steps/steps.css";
import "./steps/steps2.css";

interface CreateFlowProps {
  userId: string;
  active: boolean;
  projectToLoad: Project | null;
  onLoaded: () => void;
  onSave: (draft: ProjectDraft) => void;
  createKey?: number; // change à chaque clic sur « Créer une vidéo »
}

type Stage = "type" | "format" | "script" | "voice" | "subtitles" | "audio" | "media" | "scenes" | "montage";

const STEPS: { stage: Stage; label: string }[] = [
  { stage: "type", label: "Type" },
  { stage: "format", label: "Format" },
  { stage: "script", label: "Script" },
  { stage: "voice", label: "Voix" },
  { stage: "subtitles", label: "Sous-titres" },
  { stage: "audio", label: "Audio / Musique" },
  { stage: "media", label: "Images" },
  { stage: "scenes", label: "Scènes" },
  { stage: "montage", label: "Montage" },
];

function CreateFlow({ userId, active, projectToLoad, onLoaded, onSave, createKey }: CreateFlowProps) {
  // Sauvegarde automatique : après une actualisation, on reprend là où on était
  const [saved] = useState(() => loadFlow(userId));
  const [stage, setStage] = useState<Stage>(STEPS.some((s) => s.stage === saved?.stage) ? (saved?.stage as Stage) : "type");
  const [reached, setReached] = useState(saved?.reached ?? 0);
  const [restoring, setRestoring] = useState(Boolean(saved?.media?.length || saved?.hasLogo || saved?.hasAudioFile));
  const [notice, setNotice] = useState("");
  const [review, setReview] = useState(false); // panneau d'analyse du script ouvert
  const [reviewedScript, setReviewedScript] = useState(""); // script déjà validé par l'utilisateur
  // « Récit en images » reste monté une fois ouvert pour garder les fichiers choisis
  const [storyOpen, setStoryOpen] = useState(false);
  const [vectorOpen, setVectorOpen] = useState(false); // projet « Animation vectorielle 2D »
  const [subsOpen, setSubsOpen] = useState(false); // projet « Sous-titres IA »
  const [storyUsed, setStoryUsed] = useState(false);

  const [format, setFormat] = useState<Format>(saved?.format ?? "9:16");
  const [projectId, setProjectId] = useState<string | undefined>(saved?.projectId);
  const [title, setTitle] = useState(saved?.title ?? "");
  const [platform, setPlatform] = useState<Platform>(saved?.platform ?? "TikTok");
  const [mode, setMode] = useState<ScriptMode>(saved?.mode ?? "inspire");
  const [script, setScript] = useState(saved?.script ?? "");
  const [voiceURI, setVoiceURI] = useState(saved?.voiceURI ?? "");
  const [voiceStyle, setVoiceStyle] = useState(saved?.voiceStyle ?? "naturel");
  const [rate, setRate] = useState(saved?.rate ?? 1);
  const [subs, setSubs] = useState<SubtitleSettings>({ ...SUBTITLE_DEFAULTS, ...saved?.subs });
  const [audio, setAudio] = useState<AudioSettings>({ ...AUDIO_DEFAULTS, ...saved?.audio, file: null });
  const [imgs, setImgs] = useState<ImageSettings>({ ...IMAGE_DEFAULTS, ...saved?.imgs, logo: null });
  const [plan, setPlan] = useState<ScenePlan>({ ...PLAN_DEFAULTS, ...saved?.plan });
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);

  const mediaRef = useRef<MediaItem[]>([]);
  const projectIdRef = useRef<string | undefined>(undefined);

  // « Créer une vidéo » : retour au choix du type de projet, le projet en cours est gardé
  const [resumeStage, setResumeStage] = useState<Stage | null>(null);
  const stageRef = useRef(stage);
  stageRef.current = stage;
  const lastCreate = useRef(createKey);
  useEffect(() => {
    if (createKey === undefined || createKey === lastCreate.current) return;
    lastCreate.current = createKey;
    setStoryOpen(false);
    setVectorOpen(false);
    setSubsOpen(false);
    setReview(false);
    if (stageRef.current !== "type") setResumeStage(stageRef.current);
    setStage("type");
    window.scrollTo({ top: 0 });
  }, [createKey]);

  const stepIndex = STEPS.findIndex((step) => step.stage === stage);
  const scriptIndex = STEPS.findIndex((step) => step.stage === "script");

  useEffect(() => {
    mediaRef.current = media;
  }, [media]);

  useEffect(() => {
    projectIdRef.current = projectId;
  }, [projectId]);

  // Libérer les fichiers au démontage
  useEffect(() => {
    return () => {
      mediaRef.current.forEach((item) => URL.revokeObjectURL(item.url));
    };
  }, []);

  // Remettre les images, le logo et la musique importée gardés dans le navigateur
  useEffect(() => {
    if (!saved) return;
    let cancelled = false;
    (async () => {
      const items: MediaItem[] = [];
      for (const m of saved.media ?? []) {
        const file = await getFile(m.id).catch(() => undefined);
        if (file) items.push({ ...m, url: URL.createObjectURL(file) });
      }
      const logo = saved.hasLogo ? await getFile("logo").catch(() => undefined) : undefined;
      const music = saved.hasAudioFile ? await getFile("musique").catch(() => undefined) : undefined;
      if (cancelled) {
        items.forEach((item) => URL.revokeObjectURL(item.url));
        return;
      }
      setMedia(items);
      if (logo) setImgs((current) => ({ ...current, logo }));
      if (music) setAudio((current) => ({ ...current, file: music }));
      setRestoring(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [saved]);

  useEffect(() => {
    if (restoring) return;
    saveFlow(userId, {
      stage, reached, projectId, format, title, platform, mode, script, voiceURI, voiceStyle, rate, subs, plan,
      audio: { ...audio, file: null },
      imgs: { ...imgs, logo: null },
      media: media.map(({ id, name, kind }) => ({ id, name, kind })),
      hasLogo: Boolean(imgs.logo),
      hasAudioFile: Boolean(audio.file),
    });
  }, [restoring, userId, stage, reached, projectId, format, title, platform, mode, script, voiceURI, voiceStyle, rate, subs, audio, imgs, plan, media]);

  useEffect(() => {
    if (restoring) return;
    (imgs.logo ? putFile("logo", imgs.logo) : deleteFile("logo")).catch(() => {});
  }, [restoring, imgs.logo]);

  useEffect(() => {
    if (restoring) return;
    (audio.file ? putFile("musique", audio.file) : deleteFile("musique")).catch(() => {});
  }, [restoring, audio.file]);

  // Couper la voix quand on quitte la page
  useEffect(() => {
    if (!active) window.speechSynthesis.cancel();
  }, [active]);

  // Ouvrir un projet depuis "Mes projets"
  useEffect(() => {
    if (!projectToLoad) return;

    window.speechSynthesis.cancel();
    setStoryOpen(false);

    // Un autre projet : on retire les médias du précédent
    if (projectToLoad.id !== projectIdRef.current) {
      mediaRef.current.forEach((item) => URL.revokeObjectURL(item.url));
      mediaRef.current = [];
      setMedia([]);
    }

    setProjectId(projectToLoad.id);
    setTitle(projectToLoad.title);
    setPlatform(projectToLoad.platform);
    setScript(projectToLoad.script);
    // Les anciens projets n'ont pas ce réglage : on le déduit du texte
    setMode(projectToLoad.scriptMode ?? (projectToLoad.script.trim() ? "text" : "none"));
    setRate(projectToLoad.rate);
    if (projectToLoad.voiceURI) setVoiceURI(projectToLoad.voiceURI);
    setVoiceStyle(projectToLoad.voiceStyle ?? "naturel");
    setFormat(projectToLoad.format ?? "9:16");
    setTimeline(projectToLoad.timeline ?? []);
    setNotice("");
    setStage("script");
    setReached(STEPS.length - 1);

    onLoaded();
  }, [projectToLoad, onLoaded]);

  // Ce qui manque dans une étape ("" = l'étape est bonne)
  function problem(step: Stage): string {
    const narrated = mode !== "none";
    if (step === "script" && narrated) {
      const words = script.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
      if (words < 3) return "Écris au moins une phrase (3 mots minimum), ou choisis « Sans texte ».";
    }
    if (step === "voice" && narrated && !voiceURI) return "Choisis une voix avant de continuer.";
    if (step === "audio" && audio.sound === "file" && !audio.file) return "Importe ta musique, ou choisis une autre option de son.";
    if (step === "media") {
      const count = media.filter((m) => m.kind === "image").length;
      if (count < 5) return `Ajoute au moins 5 images : il en manque ${5 - count}.`;
    }
    if (step === "scenes") {
      const words = narrated ? script.trim().split(/\s+/).filter(Boolean).length : 0;
      const total = narrated ? Math.max(3, ((words / 150) * 60) / rate + 1) : 30;
      const opening = (["hook", "develop", "highlight"] as const).reduce((sum, k) => sum + (plan[k].on ? plan[k].seconds : 0), 0);
      if (opening >= total - 1) return "Tes scènes d'ouverture sont plus longues que la vidéo : raccourcis-les ou désactives-en une.";
    }
    return "";
  }

  function goTo(next: Stage) {
    const target = STEPS.findIndex((step) => step.stage === next);

    for (let i = 0; i < target; i++) {
      const issue = problem(STEPS[i].stage);
      if (issue) {
        // On reste (ou on revient) sur l'étape à corriger : le message s'affiche en bas
        setNotice("");
        if (STEPS[i].stage !== stage) window.scrollTo({ top: 0 });
        setStage(STEPS[i].stage);
        setReached((current) => Math.max(current, i));
        return;
      }
    }

    setNotice("");
    setStage(next);
    setReached((current) => Math.max(current, target));
    window.scrollTo({ top: 0 });
  }

  function nextStage() {
    // Étape Script : on analyse le texte avant de continuer (sauf s'il a déjà été validé)
    if (stage === "script" && mode !== "none" && !problem("script") && script.trim() !== reviewedScript) {
      if (!review) {
        setReview(true); // 1er clic : on montre l'analyse
        return;
      }
      setReviewedScript(script.trim()); // 2e clic : l'utilisateur continue avec son texte
      setReview(false);
    }
    goTo(STEPS[Math.min(stepIndex + 1, STEPS.length - 1)].stage);
  }

  function prevStage() {
    goTo(STEPS[Math.max(stepIndex - 1, 0)].stage);
  }

  function addMedia(files: FileList) {
    const kept = Array.from(files).filter((file) => file.type.startsWith("image/") || file.type.startsWith("video/"));
    const added: MediaItem[] = kept.map((file) => ({
      id: crypto.randomUUID(),
      name: file.name,
      url: URL.createObjectURL(file),
      kind: file.type.startsWith("video/") ? "video" : "image",
    }));
    kept.forEach((file, i) => putFile(added[i].id, file).catch(() => {}));

    setMedia((current) => [...current, ...added]);
  }

  function removeMedia(id: string) {
    const target = media.find((item) => item.id === id);
    if (target) URL.revokeObjectURL(target.url);
    deleteFile(id).catch(() => {});
    setMedia((current) => current.filter((item) => item.id !== id));
  }

  function handleSave() {
    if (mode !== "none" && !script.trim()) {
      setNotice("Écris d'abord ton texte avant de sauvegarder.");
      return;
    }

    const id = projectId ?? crypto.randomUUID();
    const finalTitle = title.trim() || `Projet ${new Date().toLocaleDateString("fr-FR")}`;

    onSave({ id, title: finalTitle, script, scriptMode: mode, platform, voiceURI, voiceStyle, rate, timeline, format });

    setProjectId(id);
    setTitle(finalTitle);
    setNotice("✓ Projet sauvegardé dans « Mes projets ».");
  }

  function handleRestart() {
    if (!window.confirm("Recommencer un nouveau projet ? Ce qui n'est pas sauvegardé sera perdu.")) {
      return;
    }

    window.speechSynthesis.cancel();
    media.forEach((item) => URL.revokeObjectURL(item.url));
    clearFlow(userId);
    setSubs(SUBTITLE_DEFAULTS);
    setAudio(AUDIO_DEFAULTS);
    setImgs(IMAGE_DEFAULTS);
    setPlan(PLAN_DEFAULTS);
    setVoiceURI("");

    setMedia([]);
    setTimeline([]);
    setProjectId(undefined);
    setTitle("");
    setScript("");
    setMode("inspire");
    setNotice("");
    setStage("type");
    setResumeStage(null);
    setReached(0);
    window.scrollTo({ top: 0 });
  }

  function openStory() {
    setStoryUsed(true);
    setStoryOpen(true);
    window.scrollTo({ top: 0 });
  }

  return (
    <>
    {storyUsed && (
      <div hidden={!storyOpen}>
        <StoryStudio active={active && storyOpen} storageKey={`viral-story-${userId}`} onBack={() => setStoryOpen(false)} />
      </div>
    )}
    {vectorOpen && <FightStudio storageKey={`viral-fight-${userId}`} onBack={() => setVectorOpen(false)} />}
    {subsOpen && <SubsStudio storageKey={`viral-subs-${userId}`} onBack={() => setSubsOpen(false)} />}
    <div className="wizard" hidden={storyOpen || vectorOpen || subsOpen}>
      <ol className="wizard-steps" style={{ gridTemplateColumns: `repeat(${STEPS.length}, minmax(0, 1fr))` }}>
        {STEPS.map((step, index) => {
          const state = index < stepIndex ? "done" : index === stepIndex ? "current" : "";
          return (
            <li key={step.stage} className={state}>
              <button disabled={index > reached} onClick={() => goTo(step.stage)}>
                <span className="wizard-bar" />
                {step.label}
                {index <= reached && index !== stepIndex && step.stage !== "type" && (
                  <span style={{ marginLeft: 4, color: problem(step.stage) ? "#ffb454" : "#35d6b0" }}>{problem(step.stage) ? "●" : "✓"}</span>
                )}
              </button>
            </li>
          );
        })}
      </ol>

      {stepIndex >= scriptIndex && (
        <div className="wizard-top">
          <button className="wizard-restart" onClick={handleRestart}>
            ↺ Nouveau projet
          </button>
        </div>
      )}

      {stage === "type" && resumeStage && (script.trim() || title.trim() || media.length > 0) && (
        <div className="resume-banner">
          <div>
            <strong>⏯ Tu as un projet en cours</strong>
            <span>
              « {title.trim() || script.trim().slice(0, 45) || "Sans titre"} » · arrêté à l'étape {STEPS.find((s) => s.stage === resumeStage)?.label}
            </span>
          </div>
          <button className="resume-go" onClick={() => { const back = resumeStage; setResumeStage(null); goTo(back); }}>
            Reprendre →
          </button>
          <button className="resume-new" onClick={handleRestart}>
            ↺ Nouveau projet
          </button>
        </div>
      )}

      {stage === "type" && <TypeStep onChoose={() => { setResumeStage(null); goTo("format"); }} onStory={openStory} onVector={() => { setVectorOpen(true); window.scrollTo({ top: 0 }); }} onSubs={() => { setSubsOpen(true); window.scrollTo({ top: 0 }); }} />}

      {stage === "format" && <FormatStep format={format} setFormat={setFormat} />}

      {stage === "script" && (
        <ScriptStep
          mode={mode}
          setMode={setMode}
          title={title}
          setTitle={setTitle}
          platform={platform}
          setPlatform={setPlatform}
          script={script}
          setScript={setScript}
          rate={rate}
        />
      )}

      {stage === "script" && review && mode !== "none" && (
        <ScriptReview
          script={script}
          platform={platform}
          rate={rate}
          onUse={(better) => setScript(better)}
          onClose={() => setReview(false)}
          onContinue={() => {
            setReviewedScript(script.trim());
            setReview(false);
            goTo(STEPS[Math.min(stepIndex + 1, STEPS.length - 1)].stage);
          }}
        />
      )}

      {stage === "voice" && (
        <VoiceStep
          active={active}
          script={script}
          mode={mode}
          voiceURI={voiceURI}
          setVoiceURI={setVoiceURI}
          voiceStyle={voiceStyle}
          setVoiceStyle={setVoiceStyle}
          rate={rate}
          setRate={setRate}
        />
      )}

      {stage === "subtitles" && (
        <SubtitleStep
          script={mode === "none" ? "" : script}
          format={format}
          subs={subs}
          setSubs={setSubs}
        />
      )}

      {stage === "audio" && <MusicStep script={script} mode={mode} voiceURI={voiceURI} rate={rate} audio={audio} setAudio={setAudio} />}

      {stage === "media" && (
        <ImagesStep
          script={mode === "none" ? "" : script}
          format={format}
          media={media}
          onAdd={addMedia}
          onRemove={removeMedia}
          onReorder={setMedia}
          imgs={imgs}
          setImgs={setImgs}
        />
      )}

      {stage === "scenes" && (
        <ScenesStep
          plan={plan}
          setPlan={setPlan}
          media={media}
          format={format}
          script={script}
          rate={rate}
          narrated={mode !== "none" && script.trim().length > 0}
        />
      )}

      {stage === "montage" && (
        <MontageRecap
          format={format}
          platform={platform}
          script={script}
          mode={mode}
          voiceURI={voiceURI}
          rate={rate}
          subs={subs}
          audio={audio}
          imgs={imgs}
          plan={plan}
          media={media}
          onEdit={(target) => goTo(target)}
        />
      )}

      {stage === "montage" && (
        <VideoPreview
          script={script}
          mode={mode}
          voiceURI={voiceURI}
          rate={rate}
          format={format}
          media={media}
          subs={subs}
          audio={audio}
          imgs={imgs}
          plan={plan}
        />
      )}

      {stage === "montage" && (
        <GenerateVideo
          script={script}
          mode={mode}
          voiceURI={voiceURI}
          rate={rate}
          format={format}
          media={media}
          subs={subs}
          audio={audio}
          imgs={imgs}
          plan={plan}
        />
      )}

      {stage !== "type" && problem(stage) && (
        <p className="wizard-notice warn">🟠 {problem(stage)}</p>
      )}

      {notice && (
        <p className={notice.startsWith("✓") ? "wizard-notice ok" : "wizard-notice warn"}>
          {notice}
        </p>
      )}

      {stage !== "type" && (
        <div className="wizard-nav">
          <button onClick={prevStage}>← Étape précédente</button>

          {stage === "montage" ? (
            <button className="primary" onClick={handleSave}>
              💾 Sauvegarder le projet
            </button>
          ) : (
            <>
              {stepIndex >= scriptIndex && <button onClick={handleSave}>💾 Sauvegarder</button>}
              <button className="primary" onClick={nextStage} aria-disabled={Boolean(problem(stage))} style={problem(stage) ? { opacity: 0.45, cursor: "not-allowed" } : undefined}>
                Étape suivante →
              </button>
            </>
          )}
        </div>
      )}
    </div>
    </>
  );
}

export default CreateFlow;
