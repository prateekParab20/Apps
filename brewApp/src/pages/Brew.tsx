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
    dialRationale,
    rateDraft,
    ratings,
    setTab,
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

  const bagKey = activePersonal?.id || activeCoffee?.id || "";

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

  const milkBits =
    draft.drink === "latte" ||
    draft.drink === "cappuccino" ||
    draft.drink === "flat_white"
      ? ` · milk ${draft.milkGrams ?? "—"}g`
      : draft.drink === "americano"
        ? ` · +${draft.hotWaterGrams ?? 120}g water`
        : "";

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
        <p className="eyebrow">Ready recipes</p>
        <h1 className="page-title">Dial a cup</h1>
        <p className="lede brew-lede">
          Open a recipe, then brew and rate.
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
          Pick a drink, then tap a recipe to expand it.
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

      {draft.starterId && (
        <div className="selected-recipe" ref={ratePanelRef}>
          <div className="eyebrow">Brewing now</div>
          <div className="li-title">{draft.beanLabel}</div>
          {draft.tastingNotes && (
            <p className="rc-meta">{draft.tastingNotes}</p>
          )}
          <div className="now-stats">
            <span>{draft.doseGrams}→{draft.yieldGrams}g</span>
            <span>{formatRatio(draft.ratio)}</span>
            <span>grind {draft.grindSize}</span>
            <span>{draft.brewTempC}°C</span>
            <span>
              {draft.targetTimeSecMin}–{draft.targetTimeSecMax}s
            </span>
            <span>PI {formatPreInfusion(draft)}</span>
            {milkBits ? <span>{milkBits.replace(/^ · /, "")}</span> : null}
          </div>
          {dialRationale[0] && (
            <p className="dial-hint">{dialRationale[0]}</p>
          )}

          {!showRate ? (
            <div className="btn-row cols-2 brew-actions">
              <button
                type="button"
                className="cta"
                onClick={() => setShowRate(true)}
              >
                Rate this brew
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
              <div className="btn-row cols-2 brew-actions">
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
          <h2 className="section-title">Suggested</h2>
          <p className="muted brew-note">
            Evolves from your bag and ratings. Tap to open the full dial.
            {ratings.length > 0 ? ` · ${ratings.length} ratings` : ""}
          </p>
          <div className="recipe-list stagger">{renderCard(suggested)}</div>
        </section>
      )}

      <section className="brew-section">
        <h2 className="section-title">
          Ready {DRINK_LABELS[activeDrink]}
        </h2>
        <p className="muted brew-note">
          Tap a recipe to expand dose, grind, temp, PI, and milk — then Brew this.
        </p>
        <div className="recipe-list stagger">
          {readyList.map((r) => renderCard(r))}
        </div>
      </section>
    </div>
  );
}
