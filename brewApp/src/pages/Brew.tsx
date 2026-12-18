import { useEffect, useMemo, useRef, useState } from "react";
import { RecipeExpandCard } from "../components/RecipeExpand";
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

// Survives Brew unmount so Library → Brew this is not overwritten by Suggested.
let lastBrewAutoKey = "";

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
    rateDraft,
    saveDialIn,
    openTagWriter,
  } = useStore();

  const [rateStars, setRateStars] = useState(0);
  const [rateTags, setRateTags] = useState<TasteTag[]>([]);
  const [rateNote, setRateNote] = useState("");
  const [rateSaved, setRateSaved] = useState(false);
  const [showRate, setShowRate] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const ratePanelRef = useRef<HTMLDivElement>(null);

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

  const bagKey = activePersonal?.id || activeCoffee?.id || "";
  const recipes = useMemo(
    () => (suggested ? [suggested, ...readyList] : readyList),
    [suggested, readyList],
  );

  // Auto-pick Suggested only when drink or bag changes — never overwrite a user's tap.
  useEffect(() => {
    const first = suggested ?? readyList[0];
    if (!first) return;
    const key = `${activeDrink}|${bagKey}`;
    // Re-apply if store regen wiped starterId (mount race) or drink/bag changed.
    // Skip on remount when a saved/library pick is already in the draft.
    if (lastBrewAutoKey !== key || !draft.starterId) {
      lastBrewAutoKey = key;
      applyStarter(first);
      setExpandedId(null);
      setShowRate(false);
      return;
    }
    // Keep Suggested dials in sync after bag/ratings catch up, only if that slot is selected.
    if (
      suggested &&
      (draft.starterId ?? "").startsWith("suggested-") &&
      (draft.grindSize !== suggested.grindSize ||
        draft.brewTempC !== suggested.brewTempC ||
        draft.yieldGrams !== suggested.yieldGrams ||
        draft.beanLabel !== suggested.beanLabel)
    ) {
      applyStarter(suggested);
    }
  }, [
    activeDrink,
    bagKey,
    suggested,
    readyList,
    applyStarter,
    draft.starterId,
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
    setShowRate(false);
  }

  function toggleExpand(r: MerakiRecipe) {
    const id = r.starterId ?? r.id;
    setExpandedId((cur) => (cur === id ? null : id));
  }

  function brewRecipe(r: MerakiRecipe) {
    applyStarter(r);
    setExpandedId(r.starterId ?? r.id);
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

  async function saveCurrent() {
    await saveDialIn();
    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 1800);
  }

  function renderCard(r: MerakiRecipe) {
    const id = r.starterId ?? r.id;
    const expanded = expandedId === id;
    const active = draft.starterId === r.starterId;
    return (
      <RecipeExpandCard
        key={id}
        r={r}
        expanded={expanded}
        active={active}
        onToggle={() => toggleExpand(r)}
        onBrew={() => brewRecipe(r)}
        onRate={() => {
          brewRecipe(r);
          setShowRate(true);
        }}
        onSave={() => {
          brewRecipe(r);
          void saveDialIn(r).then(() => {
            setSavedFlash(true);
            window.setTimeout(() => setSavedFlash(false), 1800);
          });
        }}
        onTag={() => {
          brewRecipe(r);
          openTagWriter();
        }}
      />
    );
  }

  return (
    <div className="brew-compact">
      <header className="brew-hero">
        <h1 className="page-title">Brew</h1>
      </header>

      <section className="focus-panel" aria-label="Drink">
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

      {draft.starterId && (
        <div className="selected-recipe" ref={ratePanelRef}>
          <div className="now-stats">
            <span>
              <small>Dose</small>
              {draft.doseGrams}→{draft.yieldGrams}g
            </span>
            <span>
              <small>Ratio</small>
              {formatRatio(draft.ratio)}
            </span>
            <span>
              <small>Grind</small>
              {draft.grindSize}
            </span>
            <span>
              <small>Temp</small>
              {draft.brewTempC}°C
            </span>
            <span>
              <small>Time</small>
              {draft.targetTimeSecMin}–{draft.targetTimeSecMax}s
            </span>
            <span>
              <small>Pre-infusion</small>
              {formatPreInfusion(draft)}
            </span>
          </div>

          {!showRate ? (
            <div className="btn-row cols-2 brew-actions">
              <button
                type="button"
                className="cta"
                onClick={() => setShowRate(true)}
              >
                Rate
              </button>
              <button
                type="button"
                className="cta ghost"
                onClick={() => void saveCurrent()}
              >
                {savedFlash ? "Saved" : "Save"}
              </button>
            </div>
          ) : (
            <div className="rate-panel">
              <h2 className="section-title">How was it?</h2>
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
              <div className="btn-row cols-2 brew-actions">
                <button
                  type="button"
                  className="cta"
                  disabled={rateStars < 1}
                  onClick={() => void submitRating()}
                >
                  {rateSaved ? "Saved" : "Save rating"}
                </button>
                <button
                  type="button"
                  className="cta ghost"
                  onClick={() => setShowRate(false)}
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <section className="brew-section">
        <h2 className="section-title">Recipes</h2>
        <div className="recipe-list stagger">
          {recipes.map((r) => renderCard(r))}
        </div>
      </section>
    </div>
  );
}
