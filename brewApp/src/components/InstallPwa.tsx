import { useEffect, useState } from "react";
import {
  clearDeferredInstall,
  getDeferredInstall,
  isIosSafari,
  isStandaloneDisplay,
  subscribeInstallPrompt,
  type BeforeInstallPromptEvent,
} from "../lib/pwa";

export function InstallPwa() {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(
    null,
  );
  const [iosHint, setIosHint] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem("brewsense_pwa_dismiss") === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (isStandaloneDisplay()) return;
    const unsub = subscribeInstallPrompt(setPromptEvent);
    return () => {
      unsub();
    };
  }, []);

  useEffect(() => {
    if (isStandaloneDisplay() || dismissed) return;
    if (isIosSafari()) setIosHint(true);
  }, [dismissed]);

  if (dismissed || isStandaloneDisplay()) return null;
  if (!promptEvent && !iosHint) return null;

  const dismiss = () => {
    setDismissed(true);
    setIosHint(false);
    try {
      sessionStorage.setItem("brewsense_pwa_dismiss", "1");
    } catch {
      /* ignore */
    }
  };

  const install = async () => {
    const ev = promptEvent ?? getDeferredInstall();
    if (!ev) return;
    await ev.prompt();
    await ev.userChoice;
    clearDeferredInstall();
    setPromptEvent(null);
  };

  return (
    <div className="pwa-banner" role="region" aria-label="Install Brewsense">
      <div className="pwa-banner-copy">
        <strong>Install Brewsense</strong>
        <span className="muted">
          {iosHint
            ? "Share → Add to Home Screen for a full-screen app."
            : "Add to your home screen for quick dial-ins."}
        </span>
      </div>
      <div className="pwa-banner-actions">
        {promptEvent && (
          <button type="button" className="cta" onClick={() => void install()}>
            Install
          </button>
        )}
        <button type="button" className="cta ghost" onClick={dismiss}>
          Not now
        </button>
      </div>
    </div>
  );
}
