import { useEffect, useState } from "react";
import {
  DRINK_LABELS,
  formatDose,
  formatGrams,
  formatPreInfusion,
  formatRatio,
} from "../lib/recipeEngine";
import { useStore } from "../lib/store";

export function DemoSend() {
  const { demoOpen, setDemoOpen, draft, openTagWriter } = useStore();
  const [phase, setPhase] = useState<"hold" | "ok">("hold");

  useEffect(() => {
    if (!demoOpen) {
      setPhase("hold");
      return;
    }
    const t = window.setTimeout(() => setPhase("ok"), 2200);
    return () => window.clearTimeout(t);
  }, [demoOpen]);

  if (!demoOpen) return null;

  return (
    <div className="overlay" role="dialog" aria-modal="true">
      <div className="sheet">
        <span className="badge">Demo</span>
        <div className="demo-stage">
          <div className="pulse-ring">
            <div className="machine-mark" aria-hidden />
          </div>
          {phase === "hold" ? (
            <>
              <h2 className="brand" style={{ fontSize: "1.35rem" }}>
                Hold near CoffeeSense pad
              </h2>
              <p className="muted">
                Preview only — browsers cannot write Meraki’s MIFARE Classic
                format. Use Write Tag for a real Android → tag → machine path.
              </p>
            </>
          ) : (
            <>
              <h2 className="brand" style={{ fontSize: "1.35rem" }}>
                Recipe ready
              </h2>
              <p className="li-title">{draft.beanLabel}</p>
              <p className="li-meta">
                {DRINK_LABELS[draft.drink]} · {formatDose(draft.doseGrams)} →{" "}
                {formatGrams(draft.yieldGrams)} · {draft.brewTempC}°C · grind {draft.grindSize}{" "}
                · {formatRatio(draft.ratio)} · PI {formatPreInfusion(draft)}
              </p>
            </>
          )}
        </div>
        <div className="btn-row">
          {phase === "ok" && (
            <button
              type="button"
              className="cta"
              onClick={() => {
                setDemoOpen(false);
                openTagWriter(draft);
              }}
            >
              Write real MIFARE tag
            </button>
          )}
          <button
            type="button"
            className="cta secondary"
            onClick={() => setDemoOpen(false)}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
