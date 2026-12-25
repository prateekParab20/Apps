import {
  DRINK_LABELS,
  formatDose,
  formatGrams,
  formatPreInfusion,
  formatRatio,
} from "../lib/recipeEngine";
import type { MerakiRecipe, PreInfusionBar, SteamLevel } from "../lib/types";

function isSuggested(r: MerakiRecipe) {
  return (r.starterId ?? r.id).startsWith("suggested-");
}

function DialCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="dial-cell">
      <span className="dial-label">{label}</span>
      <span className="dial-value">{value}</span>
    </div>
  );
}

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

function StepCell({
  label,
  value,
  onStep,
  decreaseLabel,
  increaseLabel,
}: {
  label: string;
  value: string;
  onStep: (dir: -1 | 1) => void;
  decreaseLabel: string;
  increaseLabel: string;
}) {
  return (
    <div className="dial-cell dial-cell-edit">
      <span className="dial-label">{label}</span>
      <div className="dial-step">
        <button type="button" aria-label={decreaseLabel} onClick={() => onStep(-1)}>
          −
        </button>
        <span className="dial-value">{value}</span>
        <button type="button" aria-label={increaseLabel} onClick={() => onStep(1)}>
          +
        </button>
      </div>
    </div>
  );
}

export function RecipeDialGrid({
  r,
  editing = false,
  onChange,
}: {
  r: MerakiRecipe;
  editing?: boolean;
  onChange?: (next: MerakiRecipe) => void;
}) {
  const milk =
    r.drink === "latte" || r.drink === "cappuccino" || r.drink === "flat_white";

  function patch(partial: Partial<MerakiRecipe>) {
    if (!onChange) return;
    const next = { ...r, ...partial };
    next.doseGrams = Math.round(next.doseGrams * 10) / 10;
    next.yieldGrams = Math.round(next.yieldGrams);
    next.ratio = Math.round((next.yieldGrams / Math.max(next.doseGrams, 0.1)) * 10) / 10;
    onChange(next);
  }

  if (editing && onChange) {
    return (
      <div className="dial-grid" aria-label="Adjust recipe settings">
        <StepCell
          label="Dose"
          value={formatDose(r.doseGrams)}
          decreaseLabel="Decrease dose"
          increaseLabel="Increase dose"
          onStep={(dir) =>
            patch({ doseGrams: clamp(Math.round((r.doseGrams + dir * 0.1) * 10) / 10, 8, 24) })
          }
        />
        <StepCell
          label="Yield"
          value={formatGrams(r.yieldGrams)}
          decreaseLabel="Decrease yield"
          increaseLabel="Increase yield"
          onStep={(dir) => patch({ yieldGrams: clamp(r.yieldGrams + dir, 16, 60) })}
        />
        <DialCell label="Ratio" value={formatRatio(r.ratio)} />
        <StepCell
          label="Grind"
          value={String(r.grindSize)}
          decreaseLabel="Finer grind"
          increaseLabel="Coarser grind"
          onStep={(dir) => patch({ grindSize: clamp(r.grindSize + dir, 1, 45) })}
        />
        <StepCell
          label="Brew temp"
          value={`${r.brewTempC}°C`}
          decreaseLabel="Lower brew temperature"
          increaseLabel="Raise brew temperature"
          onStep={(dir) => patch({ brewTempC: clamp(r.brewTempC + dir, 85, 96) })}
        />
        <div className="dial-cell dial-cell-edit dial-span">
          <span className="dial-label">Pre-infuse</span>
          <div className="dial-choice-row">
            <button
              type="button"
              className={`drink-chip${!r.preInfusion ? " active" : ""}`}
              onClick={() => patch({ preInfusion: false })}
            >
              Off
            </button>
            {([3, 4] as PreInfusionBar[]).map((bar) => (
              <button
                key={bar}
                type="button"
                className={`drink-chip${r.preInfusion && r.preInfusionBar === bar ? " active" : ""}`}
                onClick={() => patch({ preInfusion: true, preInfusionBar: bar })}
              >
                {bar} bar
              </button>
            ))}
          </div>
          {r.preInfusion && (
            <div className="dial-step">
              <button
                type="button"
                aria-label="Shorter pre-infusion"
                onClick={() => patch({ preInfusionSec: clamp(r.preInfusionSec - 1, 5, 15) })}
              >
                −
              </button>
              <span className="dial-value">{r.preInfusionSec}s</span>
              <button
                type="button"
                aria-label="Longer pre-infusion"
                onClick={() => patch({ preInfusionSec: clamp(r.preInfusionSec + 1, 5, 15) })}
              >
                +
              </button>
            </div>
          )}
        </div>
        {milk && (
          <>
            <StepCell
              label="Milk"
              value={`${r.milkGrams ?? 0}g`}
              decreaseLabel="Less milk"
              increaseLabel="More milk"
              onStep={(dir) =>
                patch({ milkGrams: clamp((r.milkGrams ?? 120) + dir * 5, 40, 300) })
              }
            />
            <StepCell
              label="Milk temp"
              value={`${r.milkTempC ?? 58}°C`}
              decreaseLabel="Cooler milk"
              increaseLabel="Hotter milk"
              onStep={(dir) =>
                patch({ milkTempC: clamp((r.milkTempC ?? 58) + dir, 45, 70) })
              }
            />
            <div className="dial-cell dial-cell-edit dial-span">
              <span className="dial-label">Steam</span>
              <div className="dial-choice-row">
                {(["mild", "medium", "strong"] as SteamLevel[]).map((level) => (
                  <button
                    key={level}
                    type="button"
                    className={`drink-chip${(r.steamLevel ?? "medium") === level ? " active" : ""}`}
                    onClick={() => patch({ steamLevel: level })}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
        {r.drink === "americano" && (
          <StepCell
            label="Water"
            value={`${r.hotWaterGrams ?? 120}g`}
            decreaseLabel="Less water"
            increaseLabel="More water"
            onStep={(dir) =>
              patch({ hotWaterGrams: clamp((r.hotWaterGrams ?? 120) + dir * 5, 40, 250) })
            }
          />
        )}
        <p className="dial-note">
          Lower grind is finer. Change the dial to match the shot you pulled.
          The next suggestion starts from these settings.
        </p>
      </div>
    );
  }

  return (
    <div className="dial-grid" aria-label="Recipe settings">
      <DialCell label="Dose" value={formatDose(r.doseGrams)} />
      <DialCell label="Yield" value={formatGrams(r.yieldGrams)} />
      <DialCell label="Ratio" value={formatRatio(r.ratio)} />
      <DialCell label="Grind" value={String(r.grindSize)} />
      <DialCell label="Brew temp" value={`${r.brewTempC}°C`} />
      <DialCell label="Pre-infuse" value={formatPreInfusion(r)} />
      {milk && (
        <>
          <DialCell label="Milk" value={`${r.milkGrams ?? "—"}g`} />
          <DialCell
            label="Steam"
            value={
              r.milkTempC
                ? `${r.milkTempC}°C · ${r.steamLevel ?? "medium"}`
                : r.steamLevel ?? "—"
            }
          />
          <DialCell label="Cup" value={r.cupSize ?? "M"} />
        </>
      )}
      {r.drink === "americano" && (
        <DialCell label="Water" value={`${r.hotWaterGrams ?? 120}g`} />
      )}
      <p className="dial-note">
        Shot time is the pour, not a setting. About {r.targetTimeSecMin}–
        {r.targetTimeSecMax}s is a guide. If it runs fast, grind one step finer.
        Gen 2 grind is 1–45, and lower is finer. A new bag starts at 13.
      </p>
      <p className="dial-note">
        Pre-infusion is in Settings. A new bag starts at 3 bar for 5 seconds.
        Group-head temperature is a separate setting — leave it while you dial
        the shot, and change brew temperature on the extraction screen.
      </p>
    </div>
  );
}

export function RecipeExpandCard({
  r,
  expanded,
  active,
  onToggle,
  onBrew,
  onSave,
  onTag,
  onRate,
}: {
  r: MerakiRecipe;
  expanded: boolean;
  active?: boolean;
  onToggle: () => void;
  onBrew?: () => void;
  onSave?: () => void;
  onTag?: () => void;
  onRate?: () => void;
}) {
  const suggested = isSuggested(r);
  return (
    <article
      className={`recipe-option recipe-expand${active ? " active" : ""}${suggested ? " suggested" : ""}${expanded ? " open" : ""}`}
    >
      <button
        type="button"
        className="recipe-expand-head"
        aria-expanded={expanded}
        onClick={onToggle}
      >
        <div className="recipe-expand-copy">
          <div className="ro-top">
            <div className="rc-title">
              {r.beanLabel}
            </div>
            {r.ratingCount ? (
              <div className="rc-rating">{r.avgRating?.toFixed(1)}★</div>
            ) : null}
          </div>
          <div className="rc-meta">
            {DRINK_LABELS[r.drink]} · {formatDose(r.doseGrams).replace("g", "")}→{formatGrams(r.yieldGrams)} · {r.brewTempC}
            °C · aim {r.targetTimeSecMin}–{r.targetTimeSecMax}s
          </div>
        </div>
        <span className="recipe-chevron" aria-hidden="true">
          {expanded ? "▴" : "▾"}
        </span>
      </button>

      {expanded && (
        <div className="recipe-expand-body">
          {r.tastingNotes && <p className="rc-meta recipe-notes">{r.tastingNotes}</p>}
          <p className="muted recipe-why">
            {r.roastLevel} roast
            {r.grindMode ? ` · grind ${r.grindMode}` : ""}
            {r.brewMode ? ` · brew ${r.brewMode}` : ""}
          </p>
          <RecipeDialGrid r={r} />
          <div className="btn-row cols-2 recipe-expand-actions">
            {onBrew && (
              <button type="button" className="cta" onClick={onBrew}>
                Brew this
              </button>
            )}
            {onRate && (
              <button type="button" className="cta secondary" onClick={onRate}>
                Rate
              </button>
            )}
            {onSave && (
              <button type="button" className="cta ghost" onClick={onSave}>
                Save
              </button>
            )}
            {onTag && (
              <button type="button" className="cta ghost" onClick={onTag}>
                NFC
              </button>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
