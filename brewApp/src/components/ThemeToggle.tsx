import { useEffect, useState } from "react";
import {
  applyTheme,
  readThemeMode,
  writeThemeMode,
  type ThemeMode,
} from "../lib/theme";

const MODES: { id: ThemeMode; label: string }[] = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "Auto" },
];

export function ThemeToggle() {
  const [mode, setMode] = useState<ThemeMode>(() => readThemeMode());

  useEffect(() => {
    applyTheme(mode);
    writeThemeMode(mode);
  }, [mode]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (readThemeMode() === "system") applyTheme("system");
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return (
    <div className="theme-toggle" role="group" aria-label="Color theme">
      {MODES.map((m) => (
        <button
          key={m.id}
          type="button"
          className={mode === m.id ? "on" : undefined}
          onClick={() => setMode(m.id)}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}
