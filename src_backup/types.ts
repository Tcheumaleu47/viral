export type Page = "Dashboard" | "Studio" | "Mes projets" | "Paramètres";

export type Platform = "TikTok" | "Instagram" | "YouTube";

export interface ProjectDraft {
  id?: string;
  title: string;
  script: string;
  platform: Platform;
  voiceURI: string;
  rate: number;
}

export interface Project extends ProjectDraft {
  id: string;
  createdAt: number;
}


export interface User {
  id: string;
  name: string;
  email: string;
}
