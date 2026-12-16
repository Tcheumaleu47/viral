import type { Format, Platform } from "../../types";
import type { ScriptMode } from "./shared";
import type { SubtitleSettings } from "./SubtitleStep";
import type { AudioSettings } from "./MusicStep";
import type { ImageSettings } from "./ImagesStep";
import type { ScenePlan } from "./ScenesStep";

// Sauvegarde automatique du projet en cours (Texte → Vidéo)
// - les réglages vont dans le localStorage
// - les fichiers (images, logo, musique importée) vont dans IndexedDB

export interface SavedFlow {
  stage?: string;
  reached?: number;
  projectId?: string;
  format?: Format;
  title?: string;
  platform?: Platform;
  mode?: ScriptMode;
  script?: string;
  voiceURI?: string;
  voiceStyle?: string;
  rate?: number;
  subs?: Partial<SubtitleSettings>;
  audio?: Partial<AudioSettings>;
  imgs?: Partial<ImageSettings>;
  plan?: Partial<ScenePlan>;
  media?: { id: string; name: string; kind: "image" | "video" }[];
  hasLogo?: boolean;
  hasAudioFile?: boolean;
}

const key = (userId: string) => `viral-flow-${userId}`;

export function loadFlow(userId: string): SavedFlow | null {
  try {
    const raw = localStorage.getItem(key(userId));
    return raw ? (JSON.parse(raw) as SavedFlow) : null;
  } catch {
    return null;
  }
}

export function saveFlow(userId: string, data: SavedFlow) {
  try {
    localStorage.setItem(key(userId), JSON.stringify(data));
  } catch {
    // stockage plein ou bloqué : on continue sans sauvegarde
  }
}

function openFiles(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("viral-projet", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("fichiers");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function filesRun<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await openFiles();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("fichiers", mode);
    const request = work(tx.objectStore("fichiers"));
    tx.oncomplete = () => {
      db.close();
      resolve(request ? request.result : undefined);
    };
    tx.onerror = () => reject(tx.error);
  });
}

export const putFile = (id: string, file: File) => filesRun("readwrite", (s) => { s.put(file, id); });
export const getFile = (id: string) => filesRun<File | undefined>("readonly", (s) => s.get(id));
export const deleteFile = (id: string) => filesRun("readwrite", (s) => { s.delete(id); });

export function clearFlow(userId: string) {
  try {
    localStorage.removeItem(key(userId));
  } catch {
    // rien à effacer
  }
  filesRun("readwrite", (s) => { s.clear(); }).catch(() => {});
}