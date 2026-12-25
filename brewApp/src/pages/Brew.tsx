import { useEffect, useMemo, useRef, useState } from "react";
import { RecipeDialGrid } from "../components/RecipeExpand";
import { DRINK_LABELS } from "../lib/recipeEngine";
import { useStore } from "../lib/store";
import type { DrinkKind, MerakiRecipe, TasteTag } from "../lib/types";

const DRINKS: DrinkKind[] = [
  "espresso",
  "latte",
  "cappuccino",
  "flat_white",
  "americano",
];

const MISS_TAGS: { id: TasteTag; label: string }[] = [
  { id: "sour", label: "Sour" },
  { id: "bitter", label: "Bitter" },
  { id: "weak", label: "Weak" },
  { id: "harsh", label: "Harsh" },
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
      {[1, 2, 3, 4, 5].map((n) => {
        const fill = value >= n ? 100 : value >= n - 0.5 ? 50 : 0;
        return (
          <span key={n} className="star">
            <span className="star-base" aria-hidden="true">
              ★
            </span>
            <span className="star-fill" style={{ width: `${fill}%` }} aria-hidden="true">
              ★
            </span>
            <button
              type="button"
              className="star-hit left"
              aria-label={`${n - 0.5} stars`}
              onClick={() => onChange(n - 0.5)}
            />
            <button
              type="button"
              className="star-hit right"
              aria-label={`${n} stars`}
              onClick={() => onChange(n)}
            />
          </span>
        );
      })}
      <span className="star-value">{value ? `${value}★` : "Tap a star, or the left half for a half star"}</span>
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
    draftEdited,
    updateDraftDial,
    restoreSuggestedDial,
  } = useStore();
  const [adjusting, setAdjusting] = useState(false);

  const [rateStars, setRateStars] = useState(0);
  const [rateTags, setRateTags] = useState<TasteTag[]>([]);
  const [rateNote, setRateNote] = useState("");
  const [showRate, setShowRate] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const ratePanelRef = useRef<HTMLDivElement>(null);
  const [sheetOpen, setSheetOpen] = useState(true);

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
      setShowRate(false);
      return;
    }
    // Keep Suggested dials in sync after bag/ratings catch up, only if that slot is selected.
    if (
      !draftEdited &&
      suggested &&
      (draft.starterId ?? "").startsWith("suggested-") &&
      (draft.grindSize !== suggested.grindSize ||
        draft.brewTempC !== suggested.brewTempC ||
        draft.yieldGrams !== suggested.yieldGrams ||
        draft.doseGrams !== suggested.doseGrams ||
        draft.preInfusionSec !== suggested.preInfusionSec ||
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
    draftEdited,
    draft.starterId,
    draft.grindSize,
    draft.brewTempC,
    draft.yieldGrams,
    draft.doseGrams,
    draft.preInfusionSec,
    draft.beanLabel,
  ]);

  useEffect(() => {
    if (!sheetOpen) return;
    ratePanelRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }, [draft.starterId, sheetOpen, showRate]);

  function pickDrink(d: DrinkKind) {
    setActiveDrink(d);
    setSheetOpen(true);
    setShowRate(false);
    setAdjusting(false);
  }

  function brewRecipe(r: MerakiRecipe) {
    if (sheetOpen && draft.starterId === r.starterId) {
      setSheetOpen(false);
      setShowRate(false);
      return;
    }
    applyStarter(r);
    setSheetOpen(true);
    setShowRate(false);
    setAdjusting(false);
  }

  function toggleTag(tag: TasteTag) {
    setRateTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  }

  async function submitRating() {
    if (rateStars < 0.5) return;
    await rateDraft(rateStars, rateTags, rateNote);
    setRateStars(0);
    setRateTags([]);
    setRateNote("");
    setShowRate(false);
    setSheetOpen(true);
  }

  async function saveCurrent() {
    await saveDialIn();
    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 1800);
  }

  const selectedInList = recipes.some((r) => draft.starterId === r.starterId);

  function renderDialCard() {
    return (
      <div className="selected-recipe" ref={ratePanelRef} key={draft.starterId}>
        <div className="rc-title selected-recipe-name">{draft.beanLabel}</div>
        {isSuggested(draft) && draft.tastingNotes ? (
          <p className="dial-note suggestion-why">{draft.tastingNotes}</p>
        ) : null}
        <RecipeDialGrid
          r={draft}
          editing={adjusting}
          onChange={updateDraftDial}
        />

        {!showRate ? (
          <div className="btn-row cols-2 brew-actions">
            <button
              type="button"
              className="cta"
              onClick={() => {
                setAdjusting(false);
                setShowRate(true);
              }}
            >
              Rate
            </button>
            <button
              type="button"
              className="cta ghost"
              onClick={() => setAdjusting((open) => !open)}
            >
              {adjusting ? "Done" : "Adjust"}
            </button>
            {draftEdited && (
              <button
                type="button"
                className="cta ghost"
                onClick={() => {
                  restoreSuggestedDial();
                  setAdjusting(false);
                }}
              >
                Use suggestion
              </button>
            )}
            <button
              type="button"
              className="cta ghost"
              onClick={() => void saveCurrent()}
            >
              {savedFlash ? "Saved" : "Save"}
            </button>
            <button
              type="button"
              className="cta ghost"
              onClick={() => openTagWriter()}
            >
              NFC
            </button>
          </div>
        ) : (
          <div className="rate-panel">
            <h2 className="section-title">How was it?</h2>
            <Stars
              value={rateStars}
              onChange={(n) => {
                setRateStars(n);
                if (n >= 4) setRateTags([]);
              }}
            />
            {rateStars > 0 && rateStars < 4 ? (
              <>
                <p className="dial-note">What was off?</p>
                <div className="tag-row">
                  {MISS_TAGS.map((t) => (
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
              </>
            ) : null}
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
                disabled={rateStars < 0.5}
                onClick={() => void submitRating()}
              >
                Save rating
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
    );
  }

  function renderCard(r: MerakiRecipe) {
    const id = r.starterId ?? r.id;
    const active = draft.starterId === r.starterId;
    return (
      <div className="recipe-slot" key={id}>
        {sheetOpen && active ? renderDialCard() : null}
        <button
          type="button"
          className={`recipe-option recipe-pick${active ? " active" : ""}${isSuggested(r) ? " suggested" : ""}`}
          aria-pressed={active}
          aria-expanded={active ? sheetOpen : undefined}
          onClick={() => brewRecipe(r)}
        >
          <span className="rc-title">{r.beanLabel}</span>
          {r.ratingCount ? (
            <span className="rc-rating">{r.avgRating?.toFixed(1)}★</span>
          ) : null}
        </button>
      </div>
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

      <section className="brew-section">
        <h2 className="section-title">Recipes</h2>
        {sheetOpen && draft.starterId && !selectedInList ? renderDialCard() : null}
        <div className="recipe-list stagger">
          {recipes.map((r) => renderCard(r))}
        </div>
      </section>
    </div>
  );
}
