import { useEffect, useMemo, useRef, useState } from "react";
import {
  DRINK_LABELS,
  formatPreInfusion,
  formatRatio,
} from "../lib/recipeEngine";
import { useStore } from "../lib/store";
import type { DrinkKind, TasteTag } from "../lib/types";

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

export function Brew() {
  const {
    activeCoffee,
    activePersonal,
    activeDrink,
    setActiveDrink,
    draft,
    starterCards,
    applyStarter,
    dialRationale,
    rateDraft,
    ratings,
    setTab,
  } = useStore();

  const [rateStars, setRateStars] = useState(0);
  const [rateTags, setRateTags] = useState<TasteTag[]>([]);
  const [rateNote, setRateNote] = useState("");
  const [rateSaved, setRateSaved] = useState(false);
  const [showRate, setShowRate] = useState(false);
  const ratePanelRef = useRef<HTMLDivElement>(null);

  const hasBag = Boolean(activePersonal || activeCoffee);
  const hero = activePersonal?.name || activeCoffee?.name || "Pick a bag";
  const sub = activePersonal
    ? `${activePersonal.roaster || "Your bag"}${activePersonal.caffeine === "decaf" ? " · Decaf" : ""} · ${activePersonal.roastLevel}`
    : activeCoffee
      ? `${activeCoffee.brand ? `${activeCoffee.brand} · ` : ""}${activeCoffee.country}${activeCoffee.caffeine === "decaf" ? " · Decaf" : ""}`
      : "Optional: lock a bag in Beans — recipes work either way";

  const drinkRecipes = useMemo(
    () => starterCards.filter((r) => r.drink === activeDrink),
    [starterCards, activeDrink],
  );

  // When drink changes, load the first ready recipe for that drink.
  useEffect(() => {
    const first = drinkRecipes[0];
    if (!first) return;
    if (draft.drink === activeDrink && draft.starterId) return;
    applyStarter(first);
    setShowRate(false);
  }, [activeDrink, drinkRecipes, applyStarter, draft.drink, draft.starterId]);

  useEffect(() => {
    if (!showRate) return;
    ratePanelRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }, [showRate]);

  function pickDrink(d: DrinkKind) {
    setActiveDrink(d);
    const first = starterCards.find((r) => r.drink === d);
    if (first) applyStarter(first);
    setShowRate(false);
  }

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

  const milkBits =
    draft.drink === "latte" ||
    draft.drink === "cappuccino" ||
    draft.drink === "flat_white"
      ? ` · milk ${draft.milkGrams ?? "—"}g`
      : draft.drink === "americano"
        ? ` · +${draft.hotWaterGrams ?? 120}g water`
        : "";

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
          {hasBag ? "Change" : "Bag"}
        </button>
      </div>

      <div className="drink-row brew-drinks">
        {DRINKS.map((d) => (
          <button
            key={d}
            type="button"
            className={`drink-chip${activeDrink === d ? " active" : ""}`}
            onClick={() => pickDrink(d)}
          >
            {DRINK_LABELS[d]}
          </button>
        ))}
      </div>

      <p className="muted brew-note">
        Ready recipes for {DRINK_LABELS[activeDrink]} — already dialed. Tap one,
        brew it, then rate.
      </p>

      <div className="recipe-list">
        {drinkRecipes.map((r) => {
          const active = draft.starterId === r.starterId;
          return (
            <button
              key={r.id}
              type="button"
              className={`recipe-option${active ? " active" : ""}`}
              onClick={() => {
                applyStarter(r);
                setShowRate(false);
              }}
            >
              <div className="ro-top">
                <div className="rc-title">{r.beanLabel}</div>
                <div className="rc-rating">
                  {r.ratingCount
                    ? `${r.avgRating?.toFixed(1)}★`
                    : "Try"}
                </div>
              </div>
              <div className="rc-meta">{r.tastingNotes}</div>
              <div className="ro-stats">
                <span>
                  {r.doseGrams}→{r.yieldGrams}g
                </span>
                <span>{r.brewTempC}°C</span>
                <span>
                  {r.targetTimeSecMin}–{r.targetTimeSecMax}s
                </span>
                <span>PI {formatPreInfusion(r)}</span>
                {(r.drink === "latte" ||
                  r.drink === "cappuccino" ||
                  r.drink === "flat_white") && (
                  <span>milk {r.milkGrams}g</span>
                )}
                {r.drink === "americano" && (
                  <span>+{r.hotWaterGrams}g H₂O</span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {draft.starterId && (
        <div className="selected-recipe">
          <div className="eyebrow">Brewing now</div>
          <div className="li-title">{draft.beanLabel}</div>
          {draft.tastingNotes && (
            <p className="rc-meta">{draft.tastingNotes}</p>
          )}
          <p className="li-meta">
            {draft.doseGrams}→{draft.yieldGrams}g · {formatRatio(draft.ratio)} ·
            grind {draft.grindSize} · {draft.brewTempC}°C ·{" "}
            {draft.targetTimeSecMin}–{draft.targetTimeSecMax}s · PI{" "}
            {formatPreInfusion(draft)}
            {milkBits}
          </p>
          {dialRationale[0] && (
            <p className="dial-hint">{dialRationale[0]}</p>
          )}
          <div className="btn-row brew-actions">
            <button
              type="button"
              className="cta"
              onClick={() => setShowRate(true)}
            >
              Rate this brew
            </button>
          </div>
        </div>
      )}

      {showRate && (
        <div className="rate-panel section" ref={ratePanelRef}>
          <h2 className="section-title" style={{ marginTop: 0 }}>
            How was it?
          </h2>
          <p className="muted brew-note">
            Ratings train the local dial model for your next suggestion.
            {ratings.length > 0
              ? ` ${ratings.length} stored.`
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
          <div className="btn-row brew-actions">
            <button
              type="button"
              className="cta"
              disabled={rateStars < 1}
              onClick={() => void submitRating()}
            >
              {rateSaved ? "Saved — thanks" : "Save rating"}
            </button>
            <button
              type="button"
              className="cta ghost"
              onClick={() => setShowRate(false)}
            >
              Back
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
