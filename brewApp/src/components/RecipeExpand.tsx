import {
  DRINK_LABELS,
  formatDose,
  formatGrams,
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
