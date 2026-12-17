/** Register the install SW and surface beforeinstallprompt. */

export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<(e: BeforeInstallPromptEvent | null) => void>();

function emit() {
  for (const fn of listeners) fn(deferred);
}

export function getDeferredInstall() {
  return deferred;
}

export function subscribeInstallPrompt(
  fn: (e: BeforeInstallPromptEvent | null) => void,
) {
  listeners.add(fn);
  fn(deferred);
  return () => listeners.delete(fn);
}

export function clearDeferredInstall() {
  deferred = null;
  emit();
}

export function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    emit();
  });

  window.addEventListener("appinstalled", () => {
    deferred = null;
    emit();
  });

  void navigator.serviceWorker.register("/sw.js").catch((err) => {
    console.warn("Brewsense SW registration failed", err);
  });
}

export function isStandaloneDisplay() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    // iOS Safari
    ("standalone" in navigator &&
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone))
  );
}

export function isIosSafari() {
  const ua = navigator.userAgent;
  const iOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const webkit = /WebKit/.test(ua);
  const chrome = /CriOS|FxiOS|EdgiOS/.test(ua);
  return iOS && webkit && !chrome;
}
