import { useState } from "react";
import type { ReactNode } from "react";
import type { Page, User } from "../types";

interface MenuItem {
  label: string;
  icon: string;
  page?: Page;
}

interface MenuGroup extends MenuItem {
  children?: MenuItem[];
}

const ICONS: Record<string, string[]> = {
  home: ["m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z", "M9 22V12h6v10"],
  calendar: [
    "M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
    "M16 2v4",
    "M8 2v4",
    "M3 10h18",
  ],
  image: [
    "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z",
    "M9 7a2 2 0 1 0 0 4a2 2 0 1 0 0-4z",
    "m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21",
  ],
  user: ["M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2", "M12 3a4 4 0 1 0 0 8a4 4 0 1 0 0-8z"],
  card: ["M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z", "M2 10h20"],
  userplus: [
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2",
    "M9 3a4 4 0 1 0 0 8a4 4 0 1 0 0-8z",
    "M19 8v6",
    "M22 11h-6",
  ],
  compass: [
    "M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20z",
    "M16.24 7.76L14.12 14.12L7.76 16.24L9.88 9.88z",
  ],
  plus: ["M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20z", "M8 12h8", "M12 8v8"],
  play: [
    "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z",
    "M10 8l6 4-6 4z",
  ],
  sliders: ["M21 4h-7", "M10 4H3", "M21 12h-9", "M8 12H3", "M21 20h-5", "M12 20H3", "M14 2v4", "M8 10v4", "M16 18v4"],
  sparkles: ["M12 3l1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2z"],
  mail: [
    "M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
    "m22 7-10 6L2 7",
  ],
  users: [
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2",
    "M9 3a4 4 0 1 0 0 8a4 4 0 1 0 0-8z",
    "M22 21v-2a4 4 0 0 0-3-3.87",
    "M16 3.13a4 4 0 0 1 0 7.75",
  ],
  columns: [
    "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z",
    "M12 3v18",
  ],
  file: ["M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z", "M14 2v6h6", "M16 13H8", "M16 17H8"],
  chevron: ["m18 15-6-6-6 6"],
};

function Icon({ name, size = 20 }: { name: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {(ICONS[name] ?? []).map((d, index) => (
        <path key={index} d={d} />
      ))}
    </svg>
  );
}

const MENU: MenuGroup[] = [
  { label: "Dashboard", icon: "home", page: "Dashboard" },
  {
    label: "Studio Vidéo",
    icon: "calendar",
    children: [
      { label: "Créer une vidéo", icon: "plus", page: "Studio" },
      { label: "Mes vidéos", icon: "play", page: "Mes projets" },
    ],
  },
  {
    label: "Studio Images",
    icon: "image",
    children: [
      { label: "Créer une image", icon: "plus" },
      { label: "Mes images", icon: "image" },
    ],
  },
  {
    label: "Mon compte",
    icon: "user",
    children: [
      { label: "Mes paramètres", icon: "sliders", page: "Paramètres" },
      { label: "Mon IA", icon: "sparkles" },
      { label: "Emails", icon: "mail" },
      { label: "Parrainage", icon: "users" },
    ],
  },
  { label: "Tarification", icon: "card" },
  { label: "Followers", icon: "userplus" },
  {
    label: "Découvrir",
    icon: "compass",
    children: [
      { label: "Catalogue", icon: "columns" },
      { label: "Nouveautés", icon: "file" },
    ],
  },
];

interface SideMenuProps {
  open: boolean;
  onClose: () => void;
  active: Page;
  onNavigate: (page: Page) => void;
  user: User;
  onLogout: () => void;
  logo: ReactNode;
}

function SideMenu({ open, onClose, active, onNavigate, user, onLogout, logo }: SideMenuProps) {
  const [closedGroups, setClosedGroups] = useState<Record<string, boolean>>({});

  if (!open) return null;

  function toggle(label: string) {
    setClosedGroups((current) => ({ ...current, [label]: !current[label] }));
  }

  return (
    <div className="kv-overlay" onClick={onClose}>
      <aside
        className="kv-drawer"
        role="dialog"
        aria-label="Menu principal"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="kv-drawer-head">
          {logo}
          <button className="kv-close" aria-label="Fermer le menu" onClick={onClose}>
            ✕
          </button>
        </div>

        <nav className="kv-nav">
          {MENU.map((group) => {
            if (!group.children) {
              const isActive = group.page === active;
              return (
                <button
                  key={group.label}
                  className={isActive ? "kv-nav-item active" : "kv-nav-item"}
                  disabled={!group.page}
                  onClick={() => group.page && onNavigate(group.page)}
                >
                  <Icon name={group.icon} />
                  {group.label}
                  {!group.page && <span className="kv-soon-tag">Bientôt</span>}
                </button>
              );
            }

            const isClosed = closedGroups[group.label];

            return (
              <div key={group.label}>
                <button
                  className="kv-group"
                  aria-expanded={!isClosed}
                  onClick={() => toggle(group.label)}
                >
                  <Icon name={group.icon} />
                  <span className="kv-group-label">{group.label}</span>
                  <span className={isClosed ? "kv-chevron closed" : "kv-chevron"}>
                    <Icon name="chevron" size={16} />
                  </span>
                </button>

                {!isClosed && (
                  <div className="kv-sub">
                    {group.children.map((child) => (
                      <button
                        key={child.label}
                        className={child.page === active ? "kv-sub-item active" : "kv-sub-item"}
                        disabled={!child.page}
                        onClick={() => child.page && onNavigate(child.page)}
                      >
                        <Icon name={child.icon} size={18} />
                        {child.label}
                        {!child.page && <span className="kv-soon-tag">Bientôt</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="kv-drawer-foot">
          <div className="kv-user">
            {user.avatar ? <img className="kv-user-pic" src={user.avatar} alt="" /> : <span aria-hidden="true">👤</span>}
            <div>
              <strong>{user.name}</strong>
              <small>{user.email}</small>
            </div>
          </div>
          <button className="kv-logout" onClick={onLogout}>
            Déconnexion
          </button>
        </div>
      </aside>
    </div>
  );
}

export default SideMenu;
