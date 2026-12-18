export type Page = "Dashboard" | "Studio" | "Mes projets" | "Paramètres";

export type Platform = "TikTok" | "Instagram" | "YouTube";

export interface ProjectDraft {
  id?: string;
  title: string;
  script: string;
  platform: Platform;
  voiceURI: string;
  rate: number;
  timeline?: TimelineItem[];
  format?: Format;
  voiceStyle?: string;
  scriptMode?: "inspire" | "text" | "none";
}

export interface Project extends ProjectDraft {
  id: string;
  createdAt: number;
}


export interface NotifPrefs {
  notifs: Record<string, boolean[]>; // [email, téléphone, site]
  quiet: { on: boolean; from: number; to: number };
  digest: "semaine" | "mois" | "jamais";
}

export interface User {
  id: string;
  name: string;
  email: string;
  bio?: string;
  tiktok?: string;
  phone?: string;
  prefs?: NotifPrefs | null;
  emailVerified?: boolean;
  avatar?: string; // adresse de la photo de profil
  banner?: string; // adresse de la bannière
  mailInTerminal?: boolean; // pas de SMTP : le code s'affiche dans le terminal du serveur
  isOwner?: boolean; // propriétaire du site : seul à voir « Services et clés »
}

export interface TimelineItem {
  id: string;
  name: string;
  type: "video" | "image" | "audio" | "text";
  start: number;
  duration: number;
}
export type Format = "16:9" | "9:16";
export interface MediaItem { id: string; name: string; url: string; kind: "image" | "video"; }
