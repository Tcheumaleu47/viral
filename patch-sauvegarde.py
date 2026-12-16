import os
p = os.path.expanduser("~/viral/src/components/CreateFlow.tsx")
s = open(p, encoding="utf-8").read()
changes = [
    # 1. Outils de sauvegarde
    ('''import "./CreateFlow.css";''',
     '''import { clearFlow, deleteFile, getFile, loadFlow, putFile, saveFlow } from "./steps/flowStore";
import "./CreateFlow.css";'''),
    # 2. Au démarrage : on reprend le projet en cours
    ('''  const [stage, setStage] = useState<Stage>("type");
  const [reached, setReached] = useState(0);''',
     '''  // Sauvegarde automatique : après une actualisation, on reprend là où on était
  const [saved] = useState(() => loadFlow(userId));
  const [stage, setStage] = useState<Stage>(STEPS.some((s) => s.stage === saved?.stage) ? (saved?.stage as Stage) : "type");
  const [reached, setReached] = useState(saved?.reached ?? 0);
  const [restoring, setRestoring] = useState(Boolean(saved?.media?.length || saved?.hasLogo || saved?.hasAudioFile));'''),
    ('''  const [format, setFormat] = useState<Format>("9:16");
  const [projectId, setProjectId] = useState<string | undefined>();
  const [title, setTitle] = useState("");
  const [platform, setPlatform] = useState<Platform>("TikTok");
  const [mode, setMode] = useState<ScriptMode>("inspire");
  const [script, setScript] = useState("");
  const [voiceURI, setVoiceURI] = useState("");
  const [voiceStyle, setVoiceStyle] = useState("naturel");
  const [rate, setRate] = useState(1);
  const [subs, setSubs] = useState<SubtitleSettings>(SUBTITLE_DEFAULTS);
  const [audio, setAudio] = useState<AudioSettings>(AUDIO_DEFAULTS);
  const [imgs, setImgs] = useState<ImageSettings>(IMAGE_DEFAULTS);
  const [plan, setPlan] = useState<ScenePlan>(PLAN_DEFAULTS);''',
     '''  const [format, setFormat] = useState<Format>(saved?.format ?? "9:16");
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
  const [plan, setPlan] = useState<ScenePlan>({ ...PLAN_DEFAULTS, ...saved?.plan });'''),
    # 3. Remettre les fichiers, puis sauvegarder à chaque changement
    ('''  // Couper la voix quand on quitte la page''',
     '''  // Remettre les images, le logo et la musique importée gardés dans le navigateur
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

  // Couper la voix quand on quitte la page'''),
    # 4. Chaque image ajoutée est gardée dans le navigateur
    ('''    const added: MediaItem[] = Array.from(files)
      .filter((file) => file.type.startsWith("image/") || file.type.startsWith("video/"))
      .map((file) => ({
        id: crypto.randomUUID(),
        name: file.name,
        url: URL.createObjectURL(file),
        kind: file.type.startsWith("video/") ? "video" : "image",
      }));
''',
     '''    const kept = Array.from(files).filter((file) => file.type.startsWith("image/") || file.type.startsWith("video/"));
    const added: MediaItem[] = kept.map((file) => ({
      id: crypto.randomUUID(),
      name: file.name,
      url: URL.createObjectURL(file),
      kind: file.type.startsWith("video/") ? "video" : "image",
    }));
    kept.forEach((file, i) => putFile(added[i].id, file).catch(() => {}));
'''),
    ('''    if (target) URL.revokeObjectURL(target.url);
''',
     '''    if (target) URL.revokeObjectURL(target.url);
    deleteFile(id).catch(() => {});
'''),
    # 5. « Nouveau projet » efface aussi la sauvegarde
    ('''    window.speechSynthesis.cancel();
    media.forEach((item) => URL.revokeObjectURL(item.url));
''',
     '''    window.speechSynthesis.cancel();
    media.forEach((item) => URL.revokeObjectURL(item.url));
    clearFlow(userId);
    setSubs(SUBTITLE_DEFAULTS);
    setAudio(AUDIO_DEFAULTS);
    setImgs(IMAGE_DEFAULTS);
    setPlan(PLAN_DEFAULTS);
    setVoiceURI("");
'''),
]
# 6. La page ouverte (Studio, Mes projets…) est gardée aussi
app_path = os.path.expanduser("~/viral/src/App.tsx")
app = open(app_path, encoding="utf-8").read()
app_old = '''  const [activePage, setActivePage] = useState<Page>("Dashboard");'''
app_new = '''  const pageKey = `viral-page-${user.id}`;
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
  }, [pageKey, activePage]);'''

if "loadFlow(userId)" in s:
    print("Déjà installé, rien à faire.")
elif not os.path.exists(os.path.expanduser("~/viral/src/components/steps/flowStore.ts")):
    print("ERREUR : crée d'abord le fichier flowStore.ts.")
else:
    missing = [i + 1 for i, (old, _) in enumerate(changes) if s.count(old) != 1]
    if missing:
        print("ERREUR : code attendu introuvable (morceaux", missing, "). Rien n'a été modifié.")
    else:
        for old, new in changes:
            s = s.replace(old, new)
        open(p, "w", encoding="utf-8").write(s)
        print("OK : sauvegarde automatique des étapes installée.")

if "viral-page-" in app:
    print("Page ouverte : déjà installé.")
elif app.count(app_old) == 1:
    open(app_path, "w", encoding="utf-8").write(app.replace(app_old, app_new))
    print("OK : la page ouverte est gardée après une actualisation.")
else:
    print("ERREUR : App.tsx différent, la page ouverte n'est pas gardée.")