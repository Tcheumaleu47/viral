import { useEffect, useMemo, useState } from "react";
import { elevenAvatar, hashOf } from "./elevenAvatar";
import "./elevenGallery.css";

export interface ElevenVoice {
  id: string;
  name: string;
  category: string;
  labels: string[];
  preview: string;
  gender?: string;
  age?: string;
  accent?: string;
  useCase?: string;
  description?: string;
  language?: string;
}

interface ElevenGalleryProps {
  voices: ElevenVoice[];
  selected: string; // "el:ID" quand une voix ElevenLabs est choisie
  playingId: string | null;
  onPlay: (key: string, url: string) => void;
  onStop: () => void;
  onPick: (key: string) => void;
}

// ---------- Langues ----------
const LANGUAGES: Record<string, [string, string]> = {
  fr: ["🇫🇷", "Français"],
  en: ["🇬🇧", "Anglais"],
  es: ["🇪🇸", "Espagnol"],
  de: ["🇩🇪", "Allemand"],
  it: ["🇮🇹", "Italien"],
  pt: ["🇵🇹", "Portugais"],
  ar: ["🇸🇦", "Arabe"],
  nl: ["🇳🇱", "Néerlandais"],
  pl: ["🇵🇱", "Polonais"],
  ru: ["🇷🇺", "Russe"],
  tr: ["🇹🇷", "Turc"],
  ja: ["🇯🇵", "Japonais"],
  ko: ["🇰🇷", "Coréen"],
  zh: ["🇨🇳", "Chinois"],
  hi: ["🇮🇳", "Hindi"],
  sv: ["🇸🇪", "Suédois"],
};
const languageOf = (code: string): [string, string] => LANGUAGES[code] ?? ["🌐", code && code !== "xx" ? code.toUpperCase() : "Autres"];

// ---------- Caractéristiques en français ----------
const WORDS: Record<string, string> = {
  female: "Femme",
  male: "Homme",
  neutral: "Neutre",
  non_binary: "Neutre",
  young: "Jeune",
  middle_aged: "Adulte",
  "middle aged": "Adulte",
  old: "Âgée",
  american: "Accent américain",
  british: "Accent britannique",
  australian: "Accent australien",
  irish: "Accent irlandais",
  french: "Accent français",
  parisian: "Accent parisien",
  canadian: "Accent canadien",
  standard: "Accent standard",
  narration: "Narration",
  narrative_story: "Histoires",
  social_media: "Réseaux sociaux",
  conversational: "Conversation",
  characters: "Personnages",
  characters_animation: "Personnages",
  informative_educational: "Éducatif",
  entertainment_tv: "Divertissement",
  news: "Infos",
  advertisement: "Publicité",
  meditation: "Méditation",
  audiobook: "Livre audio",
  calm: "Calme",
  deep: "Grave",
  warm: "Chaleureuse",
  confident: "Assurée",
  casual: "Décontractée",
  upbeat: "Énergique",
  energetic: "Énergique",
  soft: "Douce",
  raspy: "Rauque",
  husky: "Voilée",
  crisp: "Nette",
  professional: "Professionnelle",
  friendly: "Amicale",
  authoritative: "Autoritaire",
  playful: "Joueuse",
  intense: "Intense",
  mature: "Mature",
  expressive: "Expressive",
  pleasant: "Agréable",
  classy: "Élégante",
  sassy: "Insolente",
  formal: "Formelle",
  seductive: "Séduisante",
  swedish: "Accent suédois",
  castilian: "Accent castillan",
  german: "Accent allemand",
  spanish: "Accent espagnol",
  italian: "Accent italien",
};

function word(raw: string | undefined): string {
  if (!raw) return "";
  const key = raw.trim().toLowerCase();
  if (WORDS[key]) return WORDS[key];
  const clean = key.replace(/_/g, " ");
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function traits(voice: ElevenVoice): string[] {
  const list = [word(genderOf(voice)), word(voice.age), word(voice.description), word(voice.useCase), word(voice.accent)];
  if (voice.category === "cloned") list.unshift("Ma voix clonée");
  return [...new Set(list.filter(Boolean))].slice(0, 4);
}

// ---------- Genre : étiquette ElevenLabs, sinon deviné avec le prénom ----------
const FEMALE_NAMES = new Set(
  ("sarah laura alice matilda jessica lily charlotte aria grace serena dorothy emily freya glinda mimi nicole rachel domi elli gigi bella " +
    "jane anna hannah amy emma olivia sophia sophie isabella mia ava chloe zoe lucy kate katie natasha nina rose ruby eva eve julia " +
    "lea manon ines julie marie claire amelie celine elodie nathalie anne louise juliette clara lucie mathilde pauline margaux oceane " +
    "jade lina lola camille audrey caroline helene valerie sandrine isabelle christine brigitte agathe adele aurelie maya yasmine " +
    "fatima amina leila sara lucia carmen elena maria paola giulia francesca valentina martina hanna ingrid").split(" "),
);
const MALE_NAMES = new Set(
  ("roger charlie george callum liam will eric chris brian daniel bill adam antoni arnold clyde dave drew fin harry james jeremy " +
    "joseph josh michael patrick paul sam thomas ethan giovanni jack john mark peter tom ben max alex david matt matthew ryan " +
    "lucas hugo louis jules nicolas pierre antoine julien maxime alexandre guillaume mathieu theo leo jean marc olivier laurent " +
    "sebastien vincent francois henri martin benoit damien yanis mehdi karim rayan samuel gabriel raphael arthur nathan enzo " +
    "noah mohamed omar youssef carlos javier diego marco luca matteo andrea lorenzo hans klaus " +
    "lucien adrien bastien fabien florian kevin quentin romain cedric etienne remi xavier yves victor felix alain bernard gerard").split(" "),
);

function plain(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function genderOf(voice: ElevenVoice): "female" | "male" | "" {
  const label = plain(voice.gender ?? "");
  if (label === "female" || label === "femme") return "female";
  if (label === "male" || label === "homme") return "male";
  const first = plain(voice.name).split(/[^a-z]+/).find(Boolean) ?? "";
  if (MALE_NAMES.has(first)) return "male";
  if (FEMALE_NAMES.has(first)) return "female";
  if (/(ette|elle|ine|ina|ia|ie|ee|a)$/.test(first)) return "female";
  return "";
}

const GENDERS: Record<string, string> = { female: "👩 Femmes", male: "👨 Hommes", "": "🎙️ Non précisé" };

// ---------- Effets spéciaux (un par voix, toujours le même) ----------
const EFFECTS = ["aurora", "neon", "shimmer", "sparkle", "waves", "holo", "float", "glitch"];

// ---------- Favoris (gardés dans le navigateur) ----------
const FAV_KEY = "viral-eleven-favoris";
const PREF_KEY = "viral-eleven-tri";
type SortBy = "language" | "gender" | "none";
interface Prefs {
  sortBy: SortBy;
  lang: string;
  gender: string;
}
function loadPrefs(): Prefs {
  const base: Prefs = { sortBy: "language", lang: "all", gender: "all" };
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(PREF_KEY) ?? "{}");
    if (!raw || typeof raw !== "object") return base;
    const r = raw as Record<string, unknown>;
    return {
      sortBy: r.sortBy === "gender" || r.sortBy === "none" ? r.sortBy : "language",
      lang: typeof r.lang === "string" ? r.lang : "all",
      gender: typeof r.gender === "string" ? r.gender : "all",
    };
  } catch {
    return base;
  }
}
function loadFavs(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(FAV_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function ElevenGallery({ voices, selected, playingId, onPlay, onStop, onPick }: ElevenGalleryProps) {
  const [favs, setFavs] = useState<string[]>(loadFavs);
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const setPref = (change: Partial<Prefs>) => setPrefs((p) => ({ ...p, ...change }));

  useEffect(() => {
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(favs));
      localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
    } catch {
      /* stockage indisponible : les choix restent pour cette session */
    }
  }, [favs, prefs]);

  // Si aucune voix ElevenLabs n'est choisie : un favori, sinon une voix française, sinon la première
  useEffect(() => {
    if (voices.length === 0 || selected.startsWith("el:")) return;
    const pick = voices.find((v) => favs.includes(v.id)) ?? voices.find((v) => v.language === "fr") ?? voices[0];
    onPick("el:" + pick.id);
  }, [voices, selected, favs, onPick]);

  const toggleFav = (id: string) => setFavs((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));

  // Langues présentes : le français d'abord, puis les plus nombreuses
  const languages = useMemo(() => {
    const count = new Map<string, number>();
    voices.forEach((v) => count.set(v.language || "xx", (count.get(v.language || "xx") ?? 0) + 1));
    return [...count.entries()].sort((a, b) => (a[0] === "fr" ? -1 : b[0] === "fr" ? 1 : b[1] - a[1]));
  }, [voices]);

  const genders = useMemo(() => {
    const count = new Map<string, number>();
    voices.forEach((v) => count.set(genderOf(v), (count.get(genderOf(v)) ?? 0) + 1));
    return ["female", "male", ""].filter((g) => count.has(g)).map((g) => [g, count.get(g) ?? 0] as const);
  }, [voices]);

  const visible = voices.filter(
    (v) =>
      (prefs.lang === "all" || (v.language || "xx") === prefs.lang) &&
      (prefs.gender === "all" || genderOf(v) === prefs.gender),
  );
  const favVoices = visible.filter((v) => favs.includes(v.id));
  const others = visible.filter((v) => !favs.includes(v.id));

  function card(voice: ElevenVoice, index: number) {
    const key = "el:" + voice.id;
    const isSelected = key === selected;
    const isPlaying = playingId === key;
    const isFav = favs.includes(voice.id);
    const effect = EFFECTS[hashOf(voice.id) % EFFECTS.length];
    const hue = hashOf(voice.id + "teinte") % 360;

    return (
      <article
        key={key}
        className={`ev-card fx-${effect}${isSelected ? " is-selected" : ""}${isPlaying ? " is-playing" : ""}`}
        style={{ ["--ev-hue" as string]: String(hue), animationDelay: `${index * 40}ms` }}
      >
        <button
          type="button"
          className={isFav ? "ev-fav on" : "ev-fav"}
          title={isFav ? "Retirer des favoris" : "Ajouter aux favoris"}
          aria-pressed={isFav}
          onClick={() => toggleFav(voice.id)}
        >
          {isFav ? "★" : "☆"}
        </button>

        <div className="ev-avatar">
          <span className="ev-ring" aria-hidden />
          <img src={elevenAvatar(voice.id, genderOf(voice))} alt="" draggable={false} />
          {effect === "sparkle" && (
            <span className="ev-sparks" aria-hidden>
              <i>✦</i>
              <i>✧</i>
              <i>✦</i>
            </span>
          )}
          {isPlaying && (
            <span className="ev-eq" aria-hidden>
              <i />
              <i />
              <i />
              <i />
            </span>
          )}
        </div>

        <strong className="ev-name">{voice.name.split(/\s+[-–—|(]/)[0]}</strong>

        <div className="ev-traits">
          {traits(voice).map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>

        {isSelected && <span className="voice-check">✓ Choisie</span>}

        <button
          type="button"
          className="voice-play"
          onClick={() => (isPlaying ? onStop() : onPlay(key, "/api/eleven/preview?id=" + voice.id))}
        >
          {isPlaying ? "■ Stop" : "▶ Écouter"}
        </button>
        <button type="button" className="voice-pick" disabled={isSelected} onClick={() => onPick(key)}>
          {isSelected ? "Voix choisie" : "Choisir"}
        </button>
      </article>
    );
  }

  // Les voix non favorites, rangées comme l'utilisateur l'a choisi
  const groups: { key: string; title: string; list: ElevenVoice[] }[] =
    prefs.sortBy === "language"
      ? languages.map(([code]) => {
          const [flag, label] = languageOf(code);
          return { key: code, title: flag + " " + label, list: others.filter((v) => (v.language || "xx") === code) };
        })
      : prefs.sortBy === "gender"
        ? genders.map(([g]) => ({ key: g || "x", title: GENDERS[g], list: others.filter((v) => genderOf(v) === g) }))
        : [{ key: "all", title: favVoices.length > 0 ? "🎧 Les autres voix" : "", list: others }];

  return (
    <div className="ev">
      <div className="ev-controls">
        <div className="ev-row">
          <span className="ev-row-label">Ranger par</span>
          <div className="ev-seg">
            {([["language", "🌍 Langue"], ["gender", "👥 Genre"], ["none", "Aucun"]] as const).map(([value, label]) => (
              <button type="button" key={value} className={prefs.sortBy === value ? "on" : ""} onClick={() => setPref({ sortBy: value })}>
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="ev-row">
          <span className="ev-row-label">Langue</span>
          <div className="ev-filters">
            <button type="button" className={prefs.lang === "all" ? "on" : ""} onClick={() => setPref({ lang: "all" })}>
              Toutes ({voices.length})
            </button>
            {languages.map(([code, n]) => {
              const [flag, label] = languageOf(code);
              return (
                <button type="button" key={code} className={prefs.lang === code ? "on" : ""} onClick={() => setPref({ lang: code })}>
                  {flag} {label} ({n})
                </button>
              );
            })}
          </div>
        </div>

        <div className="ev-row">
          <span className="ev-row-label">Genre</span>
          <div className="ev-filters">
            <button type="button" className={prefs.gender === "all" ? "on" : ""} onClick={() => setPref({ gender: "all" })}>
              Tous ({voices.length})
            </button>
            {genders.map(([g, n]) => (
              <button type="button" key={g || "x"} className={prefs.gender === g ? "on" : ""} onClick={() => setPref({ gender: g })}>
                {GENDERS[g]} ({n})
              </button>
            ))}
          </div>
        </div>
      </div>

      {favVoices.length > 0 && (
        <>
          <h4 className="ev-group">⭐ Mes favorites</h4>
          <div className="voice-gallery">{favVoices.map(card)}</div>
        </>
      )}

      {groups
        .filter((g) => g.list.length > 0)
        .map((g) => (
          <div key={g.key}>
            {g.title && <h4 className="ev-group">{g.title}</h4>}
            <div className="voice-gallery">{g.list.map(card)}</div>
          </div>
        ))}

      {visible.length === 0 && <p className="step-info">Aucune voix avec ces filtres.</p>}
      {favs.length === 0 && <p className="ev-tip">Astuce : clique sur ☆ pour mettre une voix en favori, elle passera en haut.</p>}
    </div>
  );
}

export default ElevenGallery;