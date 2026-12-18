import type { ReactNode } from "react";
import { useStore } from "../lib/store";
import type { TabId } from "../lib/types";

const ITEMS: { id: TabId; label: string; icon: ReactNode }[] = [
  {
    id: "brew",
    label: "Brew",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M4 10h12v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-7Z" />
        <path d="M16 12h2.5a2.5 2.5 0 0 1 0 5H16" />
        <path d="M8 4c0 2 1.5 3 1.5 5M12 4c0 2 1.5 3 1.5 5" />
      </svg>
    ),
  },
  {
    id: "beans",
    label: "Beans",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <ellipse cx="12" cy="12" rx="7" ry="9" />
        <path d="M12 3c2 3 2 15 0 18" />
      </svg>
    ),
  },
  {
    id: "library",
    label: "Library",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M5 4h10a2 2 0 0 1 2 2v14l-6-3-6 3V6a2 2 0 0 1 2-2Z" />
        <path d="M19 6h1a1 1 0 0 1 1 1v13" />
      </svg>
    ),
  },
  {
    id: "scan",
    label: "Scan",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M4 8V5a1 1 0 0 1 1-1h3M20 8V5a1 1 0 0 0-1-1h-3M4 16v3a1 1 0 0 0 1 1h3M20 16v3a1 1 0 0 1-1 1h-3" />
        <path d="M7 12h10" />
      </svg>
    ),
  },
  {
    id: "tag",
    label: "NFC",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M6 8c4 0 6 4 6 8M10 6c5 0 8 5 8 10M14 4c6 0 10 6 10 12" />
        <circle cx="5" cy="18" r="1.5" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
];

export function Nav() {
  const { tab, setTab } = useStore();
  return (
    <nav className="nav" aria-label="Primary">
      {ITEMS.map((item) => (
        <button
          key={item.id}
          type="button"
          className={tab === item.id ? "active" : undefined}
          onClick={() => setTab(item.id)}
        >
          {item.icon}
          <span>{item.label}</span>
        </button>
      ))}
    </nav>
  );
}
