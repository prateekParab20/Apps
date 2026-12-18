import {
  DRINK_LABELS,
  formatPreInfusion,
  formatRatio,
} from "../lib/recipeEngine";
import type { MerakiRecipe } from "../lib/types";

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

export function RecipeDialGrid({ r }: { r: MerakiRecipe }) {
  const milk =
    r.drink === "latte" || r.drink === "cappuccino" || r.drink === "flat_white";
  return (
    <div className="dial-grid" aria-label="Recipe settings">
      <DialCell label="Dose" value={`${r.doseGrams}g`} />
      <DialCell label="Yield" value={`${r.yieldGrams}g`} />
      <DialCell label="Ratio" value={formatRatio(r.ratio)} />
      <DialCell label="Grind" value={String(r.grindSize)} />
      <DialCell label="Temp" value={`${r.brewTempC}°C`} />
      <DialCell
        label="Time"
        value={`${r.targetTimeSecMin}–${r.targetTimeSecMax}s`}
      />
      <DialCell label="Pre-infuse" value={formatPreInfusion(r)} />
      <DialCell label="Group" value={`${r.groupHeadTempC}°C`} />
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
        <div className="ro-top">
          <div className="rc-title">
            {suggested && <span className="ro-badge">For you</span>}
            {r.beanLabel}
          </div>
          <div className="rc-rating">
            {r.ratingCount
              ? `${r.avgRating?.toFixed(1)}★`
              : suggested
                ? "Learn"
                : "Open"}
          </div>
        </div>
        <div className="rc-meta">
          {DRINK_LABELS[r.drink]} · {r.doseGrams}→{r.yieldGrams}g · {r.brewTempC}
          °C · {r.targetTimeSecMin}–{r.targetTimeSecMax}s
        </div>
        <div className="recipe-expand-hint">
          {expanded ? "Tap to collapse" : "Tap for full recipe"}
          <span className="recipe-chevron" aria-hidden="true">
            {expanded ? "▴" : "▾"}
          </span>
        </div>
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
          <div className="btn-row recipe-expand-actions">
            {onBrew && (
              <button type="button" className="cta" onClick={onBrew}>
                Brew this
              </button>
            )}
            {onRate && (
              <button type="button" className="cta secondary" onClick={onRate}>
                Rate this brew
              </button>
            )}
            {onSave && (
              <button type="button" className="cta ghost" onClick={onSave}>
                Save to Library
              </button>
            )}
            {onTag && (
              <button type="button" className="cta ghost" onClick={onTag}>
                Write NFC tag
              </button>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
