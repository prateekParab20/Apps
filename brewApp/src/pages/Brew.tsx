import { useEffect, useMemo, useRef, useState } from "react";
import {
  DRINK_LABELS,
  formatPreInfusion,
  formatRatio,
} from "../lib/recipeEngine";
import { useStore } from "../lib/store";
import type { DrinkKind, MerakiRecipe, TasteTag } from "../lib/types";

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

function isSuggested(r: MerakiRecipe) {
  return (r.starterId ?? r.id).startsWith("suggested-");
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

function RecipeCard({
  r,
  active,
  onPick,
}: {
  r: MerakiRecipe;
  active: boolean;
  onPick: () => void;
}) {
  const suggested = isSuggested(r);
  return (
    <button
      type="button"
      className={`recipe-option${active ? " active" : ""}${suggested ? " suggested" : ""}`}
      onClick={onPick}
    >
      <div className="ro-top">
        <div className="rc-title">
          {suggested && <span className="ro-badge">For you</span>}
          {r.beanLabel}
        </div>
        <div className="rc-rating">
          {r.ratingCount ? `${r.avgRating?.toFixed(1)}★` : suggested ? "Learn" : "Try"}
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
          r.drink === "flat_white") && <span>milk {r.milkGrams}g</span>}
        {r.drink === "americano" && <span>+{r.hotWaterGrams}g H₂O</span>}
      </div>
    </button>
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
      : "Lock a bag in Beans — Suggested dials roast, process & brew time";

  const drinkRecipes = useMemo(
    () => starterCards.filter((r) => r.drink === activeDrink),
    [starterCards, activeDrink],
  );
  const suggested = useMemo(
    () => drinkRecipes.find(isSuggested) ?? null,
    [drinkRecipes],
  );
  const readyList = useMemo(
    () => drinkRecipes.filter((r) => !isSuggested(r)),
    [drinkRecipes],
  );

  // Prefer Suggested for you when entering a drink / when bag dials catch up after reload.
  useEffect(() => {
    const first = suggested ?? readyList[0];
    if (!first) return;
    const sameDial =
      draft.starterId === first.starterId &&
      draft.drink === first.drink &&
      draft.grindSize === first.grindSize &&
      draft.brewTempC === first.brewTempC &&
      draft.yieldGrams === first.yieldGrams &&
      draft.beanLabel === first.beanLabel;
    if (sameDial) return;
    applyStarter(first);
    setShowRate(false);
  }, [
    activeDrink,
    suggested,
    readyList,
    applyStarter,
    draft.starterId,
    draft.drink,
    draft.grindSize,
    draft.brewTempC,
    draft.yieldGrams,
    draft.beanLabel,
  ]);

  useEffect(() => {
    if (!showRate) return;
    ratePanelRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }, [showRate]);

  function pickDrink(d: DrinkKind) {
    setActiveDrink(d);
    const first =
      starterCards.find((r) => r.drink === d && isSuggested(r)) ??
      starterCards.find((r) => r.drink === d);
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
      <header className="brew-hero">
        <p className="eyebrow">Ready recipes</p>
        <h1 className="brand brew-brand">Brewsense</h1>
        <p className="lede brew-lede">
          Dialed for your bag’s roast & process — try one, rate, Suggested learns.
        </p>
      </header>

      <div className="bag-head bag-card">
        <div>
          <div className="eyebrow">Bag</div>
          <div className="li-title">{hero}</div>
          <p className="li-meta">{sub}</p>
        </div>
        <button
          type="button"
          className="cta secondary bag-change"
          onClick={() => setTab("beans")}
        >
          {hasBag ? "Change" : "Pick"}
        </button>
      </div>

      <section className="focus-panel" aria-label="Drink">
        <h2 className="focus-title">Focus on the cup</h2>
        <p className="focus-lede">
          Pick a drink — settings are already dialed.
        </p>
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
      </section>

      {/* Rate sits with the selected brew — above the recipe lists so it’s not buried. */}
      {draft.starterId && (
        <div className="selected-recipe" ref={ratePanelRef}>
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

          {!showRate ? (
            <div className="btn-row brew-actions">
              <button
                type="button"
                className="cta"
                onClick={() => setShowRate(true)}
              >
                Rate this brew
              </button>
            </div>
          ) : (
            <div className="rate-panel section">
              <h2 className="section-title" style={{ marginTop: 0 }}>
                How was it?
              </h2>
              <p className="muted brew-note">
                Ratings reshape Suggested for you and nudge the other recipes.
                {ratings.length > 0 ? ` ${ratings.length} stored.` : ""}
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
                  Collapse
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {suggested && (
        <section className="brew-section">
          <h2 className="section-title">More options</h2>
          <p className="muted brew-note">
            Suggested for you
            {activePersonal || activeCoffee
              ? " · bag roast & process"
              : ""}
            {ratings.length > 0 ? ` · ${ratings.length} ratings` : ""}.
          </p>
          <div className="recipe-list stagger">
            <RecipeCard
              r={suggested}
              active={draft.starterId === suggested.starterId}
              onPick={() => {
                applyStarter(suggested);
                setShowRate(false);
              }}
            />
          </div>
        </section>
      )}

      <section className="brew-section">
        <h2 className="section-title">
          Ready {DRINK_LABELS[activeDrink]}
        </h2>
        <p className="muted brew-note">Tap another recipe to switch.</p>
        <div className="recipe-list stagger">
          {readyList.map((r) => (
            <RecipeCard
              key={r.id}
              r={r}
              active={draft.starterId === r.starterId}
              onPick={() => {
                applyStarter(r);
                setShowRate(false);
              }}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
