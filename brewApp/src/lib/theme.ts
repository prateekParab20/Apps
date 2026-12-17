export type ThemeMode = "light" | "dark" | "system";

const PREF_KEY = "brewsense_theme";

export function readThemeMode(): ThemeMode {
  try {
    const v = localStorage.getItem(PREF_KEY);
    if (v === "light" || v === "dark" || v === "system") return v;
  } catch {
    /* ignore */
  }
  return "system";
}

export function writeThemeMode(mode: ThemeMode) {
  try {
    localStorage.setItem(PREF_KEY, mode);
  } catch {
    /* ignore */
  }
}

export function resolvedTheme(mode: ThemeMode): "light" | "dark" {
  if (mode === "light" || mode === "dark") return mode;
  if (typeof window !== "undefined" && window.matchMedia) {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  return "light";
}

export function applyTheme(mode: ThemeMode) {
  const resolved = resolvedTheme(mode);
  const root = document.documentElement;
  root.classList.toggle("light", resolved === "light");
  root.classList.toggle("dark", resolved === "dark");
  root.dataset.theme = resolved;
  root.style.colorScheme = resolved;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", resolved === "dark" ? "#1a120e" : "#faf6f1");
  }
}

/** Inline boot script — keep in sync with applyTheme colors. */
export const THEME_BOOT_SCRIPT = `(function(){try{var m=localStorage.getItem('${PREF_KEY}')||'system';var d=m==='dark'||(m!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;r.classList.toggle('dark',d);r.classList.toggle('light',!d);r.dataset.theme=d?'dark':'light';r.style.colorScheme=d?'dark':'light';var meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute('content',d?'#1a120e':'#faf6f1');}catch(e){}})();`;
