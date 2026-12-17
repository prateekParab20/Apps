import { useState } from "react";
import {
  DRINK_LABELS,
  formatPreInfusion,
  formatRatio,
} from "../lib/recipeEngine";
import { useStore } from "../lib/store";
import type { DrinkKind, MerakiRecipe, PreInfusionBar, TasteTag } from "../lib/types";

const DRINKS: DrinkKind[] = [
  "espresso",
  "latte",
  "cappuccino",
  "flat_white",
  "americano",
];

const TASTE_TAGS: { id: TasteTag; label: string }[] = [
  { id: "balanced", label: "Balanced" },
  { id: "sour", label: "Sour" },
  { id: "bitter", label: "Bitter" },
  { id: "weak", label: "Weak" },
  { id: "harsh", label: "Harsh" },
  { id: "sweet", label: "Sweet" },
  { id: "muted", label: "Muted" },
];

function updateNum(
  draft: MerakiRecipe,
  key: keyof MerakiRecipe,
  value: number,
): MerakiRecipe {
  const next = { ...draft, [key]: value };
  if (key === "doseGrams" || key === "yieldGrams") {
    next.ratio =
      Math.round((next.yieldGrams / Math.max(next.doseGrams, 0.1)) * 10) / 10;
  }
  if (key === "ratio") {
    next.yieldGrams = Math.round(next.doseGrams * value * 10) / 10;
  }
  return next;
}

function Stars({
  value,
  onChange,
}: {
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="stars" role="group" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          className={n <= value ? "star on" : "star"}
          aria-label={`${n} stars`}
          onClick={() => onChange(n)}
        >
          ★
        </button>
      ))}
    </div>
  );
}

type BrewPanel = "dial" | "rate";

export function Brew() {
  const {
    activeCoffee,
    activePersonal,
    activeDrink,
    setActiveDrink,
    draft,
    setDraft,
    saveDialIn,
    starterCards,
    applyStarter,
    dialRationale,
    rateDraft,
    tweakWithModel,
    ratings,
    setTab,
  } = useStore();

  const [panel, setPanel] = useState<BrewPanel>("dial");
  const [rateStars, setRateStars] = useState(0);
  const [rateTags, setRateTags] = useState<TasteTag[]>([]);
  const [rateNote, setRateNote] = useState("");
  const [rateSaved, setRateSaved] = useState(false);
  const [saved, setSaved] = useState(false);

  const hasBag = Boolean(activePersonal || activeCoffee);
  const hero = activePersonal?.name || activeCoffee?.name || "Pick a bag";
  const sub = activePersonal
    ? `${activePersonal.roaster || "Your bag"}${activePersonal.caffeine === "decaf" ? " · Decaf" : ""} · ${activePersonal.roastLevel}`
    : activeCoffee
      ? `${activeCoffee.brand ? `${activeCoffee.brand} · ` : ""}${activeCoffee.country}${activeCoffee.caffeine === "decaf" ? " · Decaf" : ""}`
      : "Beans → search caf/decaf → Use as my bag. Recipes stay on that bag.";

  const milkDrink =
    draft.drink === "latte" ||
    draft.drink === "cappuccino" ||
    draft.drink === "flat_white";

  function toggleTag(tag: TasteTag) {
    setRateTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  }

  async function submitRating() {
    if (rateStars < 1) return;
    await rateDraft(rateStars, rateTags, rateNote);
    setRateSaved(true);
    setRateStars(0);
    setRateTags([]);
    setRateNote("");
    window.setTimeout(() => setRateSaved(false), 2000);
  }

  async function onSave() {
    await saveDialIn();
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1600);
  }

  return (
    <div className="brew-compact">
      <p className="eyebrow">Brewsense</p>
      <div className="bag-head">
        <div>
          <h1 className="brand brew-title">{hero}</h1>
          <p className="lede brew-lede">{sub}</p>
        </div>
        <button
          type="button"
          className="cta secondary bag-change"
          onClick={() => setTab("beans")}
        >
          {hasBag ? "Change" : "Select"}
        </button>
      </div>

      <p className="muted brew-note" style={{ marginTop: 12 }}>
        Style templates — applied to your selected bag
      </p>
      <div className="recipe-rail">
        {starterCards.map((r) => (
          <button
            key={r.id}
            type="button"
            className={`recipe-card${draft.starterId === r.starterId ? " active" : ""}`}
            onClick={() => {
              applyStarter(r);
              setPanel("dial");
            }}
          >
            <div className="rc-title">{r.beanLabel}</div>
            <div className="rc-meta">
              {DRINK_LABELS[r.drink]} · {r.doseGrams}→{r.yieldGrams}g · PI{" "}
              {formatPreInfusion(r)}
            </div>
            <div className="rc-rating">
              {r.ratingCount
                ? `${r.avgRating?.toFixed(1)}★`
                : "Style"}
            </div>
          </button>
        ))}
      </div>

      <div className="panel-tabs" role="tablist" aria-label="Brew panels">
        <button
          type="button"
          role="tab"
          aria-selected={panel === "dial"}
          className={panel === "dial" ? "on" : undefined}
          onClick={() => setPanel("dial")}
        >
          Dial-in
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={panel === "rate"}
          className={panel === "rate" ? "on" : undefined}
          onClick={() => setPanel("rate")}
        >
          Rate
        </button>
      </div>

      {panel === "dial" ? (
        <div role="tabpanel">
          <div className="drink-row brew-drinks">
            {DRINKS.map((d) => (
              <button
                key={d}
                type="button"
                className={`drink-chip${activeDrink === d ? " active" : ""}`}
                onClick={() => setActiveDrink(d)}
              >
                {DRINK_LABELS[d]}
              </button>
            ))}
          </div>

          <div className="instrument">
            <div className="dial">
              <label>Dose</label>
              <div>
                <input
                  type="number"
                  step={0.1}
                  value={draft.doseGrams}
                  onChange={(e) =>
                    setDraft(
                      updateNum(draft, "doseGrams", Number(e.target.value)),
                    )
                  }
                />
                <span className="unit">g</span>
              </div>
            </div>
            <div className="dial">
              <label>Grind</label>
              <input
                type="number"
                step={1}
                min={8}
                max={20}
                value={draft.grindSize}
                onChange={(e) =>
                  setDraft(updateNum(draft, "grindSize", Number(e.target.value)))
                }
              />
            </div>
            <div className="dial">
              <label>Temp</label>
              <div>
                <input
                  type="number"
                  step={1}
                  min={88}
                  max={96}
                  value={draft.brewTempC}
                  onChange={(e) =>
                    setDraft(
                      updateNum(draft, "brewTempC", Number(e.target.value)),
                    )
                  }
                />
                <span className="unit">°C</span>
              </div>
            </div>
            <div className="dial">
              <label>Yield</label>
              <div>
                <input
                  type="number"
                  step={0.1}
                  value={draft.yieldGrams}
                  onChange={(e) =>
                    setDraft(
                      updateNum(draft, "yieldGrams", Number(e.target.value)),
                    )
                  }
                />
                <span className="unit">g</span>
              </div>
            </div>
            <div className="dial">
              <label>Ratio</label>
              <div className="value">{formatRatio(draft.ratio)}</div>
            </div>
            <div className="dial">
              <label>Time</label>
              <div className="value" style={{ fontSize: "1.05rem" }}>
                {draft.targetTimeSecMin}–{draft.targetTimeSecMax}
                <span className="unit">s</span>
              </div>
            </div>
          </div>

          <div className="pi-strip">
            <div className="pi-strip-head">
              <span>Pre-infusion</span>
              <button
                type="button"
                className={`toggle${draft.preInfusion ? " on" : ""}`}
                aria-pressed={draft.preInfusion}
                aria-label="Pre-infusion enabled"
                onClick={() =>
                  setDraft({ ...draft, preInfusion: !draft.preInfusion })
                }
              />
            </div>
            <div className="pi-strip-controls">
              <div className="seg">
                {([3, 4] as PreInfusionBar[]).map((bar) => (
                  <button
                    key={bar}
                    type="button"
                    className={
                      draft.preInfusionBar === bar && draft.preInfusion
                        ? "seg-btn on"
                        : "seg-btn"
                    }
                    disabled={!draft.preInfusion}
                    onClick={() =>
                      setDraft({ ...draft, preInfusionBar: bar })
                    }
                  >
                    {bar} bar
                  </button>
                ))}
              </div>
              <div className="pi-duration">
                <input
                  type="range"
                  min={5}
                  max={15}
                  step={1}
                  disabled={!draft.preInfusion}
                  value={draft.preInfusionSec}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      preInfusionSec: Number(e.target.value),
                    })
                  }
                />
                <strong>{draft.preInfusion ? `${draft.preInfusionSec}s` : "Off"}</strong>
              </div>
            </div>
          </div>

          {milkDrink && (
            <div className="instrument milk-row">
              <div className="dial">
                <label>Milk °C</label>
                <input
                  type="number"
                  value={draft.milkTempC ?? 58}
                  onChange={(e) =>
                    setDraft({ ...draft, milkTempC: Number(e.target.value) })
                  }
                />
              </div>
              <div className="dial">
                <label>Steam</label>
                <select
                  value={draft.steamLevel ?? "medium"}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      steamLevel: e.target.value as MerakiRecipe["steamLevel"],
                    })
                  }
                >
                  <option value="mild">Mild</option>
                  <option value="medium">Med</option>
                  <option value="strong">Strong</option>
                </select>
              </div>
              <div className="dial">
                <label>Milk g</label>
                <input
                  type="number"
                  value={draft.milkGrams ?? 150}
                  onChange={(e) =>
                    setDraft({ ...draft, milkGrams: Number(e.target.value) })
                  }
                />
              </div>
            </div>
          )}

          {draft.drink === "americano" && (
            <p className="muted brew-note">
              Hot water after espresso: {draft.hotWaterGrams ?? 120} g
            </p>
          )}

          {dialRationale.length > 0 && (
            <p className="dial-hint">{dialRationale[0]}</p>
          )}

          <div className="btn-row brew-actions">
            <button type="button" className="cta" onClick={() => void onSave()}>
              {saved ? "Saved" : "Save dial-in"}
            </button>
          </div>
        </div>
      ) : (
        <div role="tabpanel" className="rate-panel">
          <p className="muted brew-note">
            Rate after the shot — the local dial model tweaks the next brew.
            {ratings.length > 0
              ? ` ${ratings.length} rating${ratings.length === 1 ? "" : "s"} stored.`
              : ""}
          </p>
          <Stars value={rateStars} onChange={setRateStars} />
          <div className="tag-row">
            {TASTE_TAGS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`drink-chip${rateTags.includes(t.id) ? " active" : ""}`}
                onClick={() => toggleTag(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <input
            className="search"
            style={{ marginTop: 10 }}
            placeholder="Optional note"
            value={rateNote}
            onChange={(e) => setRateNote(e.target.value)}
          />
          {dialRationale.length > 0 && (
            <ul className="rationale">
              {dialRationale.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
          <div className="btn-row brew-actions">
            <button
              type="button"
              className="cta"
              disabled={rateStars < 1}
              onClick={() => void submitRating()}
            >
              {rateSaved ? "Saved — dial updated" : "Save rating & tweak"}
            </button>
            <button
              type="button"
              className="cta secondary"
              onClick={() => tweakWithModel()}
            >
              Re-run dial model
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
