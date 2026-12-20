/**
 * Brewsense dial model — local, open heuristic (no cloud AI).
 * Learns from your star ratings + taste tags to tweak Meraki recipes.
 * When a bag is selected, bean dials (roast / process / decaf) seed the base.
 */
import type {
  CatalogCoffee,
  MerakiRecipe,
  PersonalBean,
  PreInfusionBar,
  RecipeRating,
  TasteTag,
} from "./types";
import {
  adaptRecipeForBean,
  beanDialHints,
  roundDose,
  suggestRecipe,
} from "./recipeEngine";

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

function round1(n: number) {
  return Math.round(n * 10) / 10;
}

export interface DialAdvice {
  recipe: MerakiRecipe;
  rationale: string[];
  model: "brewsense-dial-v1";
}

export type DialStrength = "normal" | "aggressive";

function tagWeight(ratings: RecipeRating[]): Record<TasteTag, number> {
  const w: Record<TasteTag, number> = {
    balanced: 0,
    sour: 0,
    bitter: 0,
    weak: 0,
    harsh: 0,
    sweet: 0,
    muted: 0,
  };
  for (const r of ratings) {
    // Taste tags are explicit feedback — count fully even on high stars.
    // Low stars amplify the correction.
    const starBias = r.stars <= 2 ? 1.6 : r.stars === 3 ? 1.2 : 1.0;
    for (const t of r.tags) w[t] += starBias;
    if (r.stars >= 4 && r.tags.length === 0) w.balanced += 1;
  }
  return w;
}

/** Prefer recent ratings for the same roast / drink when available. */
export function relevantRatings(
  all: RecipeRating[],
  recipe: MerakiRecipe,
): RecipeRating[] {
  const same = all.filter(
    (r) =>
      r.drink === recipe.drink ||
      r.roastLevel === recipe.roastLevel ||
      (recipe.starterId && r.starterId === recipe.starterId),
  );
  return (same.length ? same : all).slice(0, 40);
}

/**
 * Tweak a recipe from taste feedback.
 * Sour → finer, hotter, longer PI / higher PI bar, longer yield
 * Bitter → coarser, cooler, shorter PI, shorter yield
 * Weak → finer or less yield
 * Harsh → longer gentler PI (3 bar longer) or lower temp
 */
export function applyDialModel(
  recipe: MerakiRecipe,
  ratings: RecipeRating[],
  strength: DialStrength = "normal",
): DialAdvice {
  const rationale: string[] = [];
  if (!ratings.length) {
    return {
      recipe,
      rationale: ["No ratings yet — using the base Meraki suggestion."],
      model: "brewsense-dial-v1",
    };
  }

  const hard = strength === "aggressive";
  const step = hard ? 2 : 1;
  const yieldStep = hard ? 4 : 2;
  const piStep = hard ? 5 : 3;
  const threshold = hard ? 0.5 : 0.8;

  const w = tagWeight(ratings);
  const next = { ...recipe };
  let grind = next.grindSize;
  let temp = next.brewTempC;
  let yieldG = next.yieldGrams;
  let piOn = next.preInfusion;
  let piBar: PreInfusionBar = next.preInfusionBar;
  let piSec = next.preInfusionSec;
  let timeMin = next.targetTimeSecMin;
  let timeMax = next.targetTimeSecMax;

  const avgStars =
    ratings.reduce((s, r) => s + r.stars, 0) / Math.max(ratings.length, 1);

  if (w.sour > w.bitter && w.sour >= threshold) {
    grind = clamp(grind - step, 8, 20);
    temp = clamp(temp + step, 88, 96);
    yieldG = Math.round(yieldG + yieldStep);
    piOn = true;
    piBar = 4;
    piSec = clamp(piSec + piStep, 5, 15);
    timeMin = clamp(timeMin + (hard ? 2 : 0), 18, 40);
    timeMax = clamp(timeMax + (hard ? 3 : 0), 22, 45);
    rationale.push(
      hard
        ? "Your sour tags → stronger push: finer grind, hotter, longer yield, 4 bar PI."
        : "Recent shots rated sour → finer grind, +1°C, longer yield, 4 bar pre-infusion.",
    );
  } else if (w.bitter > w.sour && w.bitter >= threshold) {
    grind = clamp(grind + step, 8, 20);
    temp = clamp(temp - step, 88, 96);
    yieldG = Math.round(Math.max(next.doseGrams * 1.7, yieldG - yieldStep));
    piSec = clamp(piSec - (hard ? 4 : 2), 5, 15);
    timeMin = clamp(timeMin - (hard ? 2 : 0), 18, 40);
    timeMax = clamp(timeMax - (hard ? 2 : 0), 22, 45);
    if (next.roastLevel === "dark" || next.roastLevel === "medium-dark") {
      piOn = false;
      rationale.push(
        hard
          ? "Bitter + darker roast → aggressive: coarser, cooler, shorter, PI off."
          : "Bitter + darker roast → coarser, cooler, shorter yield, pre-infusion off.",
      );
    } else {
      piBar = 3;
      rationale.push(
        hard
          ? "Your bitter tags → stronger push: coarser, cooler, shorter yield, gentler PI."
          : "Recent shots rated bitter → coarser grind, −1°C, shorter yield, gentler PI.",
      );
    }
  }

  if (w.weak >= threshold) {
    grind = clamp(grind - step, 8, 20);
    yieldG = Math.round(Math.max(next.doseGrams * 1.8, yieldG - yieldStep));
    rationale.push(
      hard
        ? "Weak cups → stronger: finer grind and tighter brew size."
        : "Weak cups → finer grind and slightly tighter brew size.",
    );
  }

  if (w.harsh >= threshold) {
    piOn = true;
    piBar = 3;
    piSec = clamp(Math.max(piSec, hard ? 10 : 8), 5, 15);
    temp = clamp(temp - step, 88, 96);
    rationale.push(
      hard
        ? "Harsh / uneven → longer 3 bar PI and cooler brew (strong correction)."
        : "Harsh / uneven → 3 bar pre-infusion longer, slightly cooler brew.",
    );
  }

  if (w.muted >= threshold && w.sour < 0.5) {
    temp = clamp(temp + step, 88, 96);
    yieldG = Math.round(yieldG + (hard ? 3 : 1));
    rationale.push(
      hard
        ? "Muted cups → hotter and more brew size (strong correction)."
        : "Muted cups → +1°C and a touch more brew size.",
    );
  }

  if (w.sweet >= 1 || (avgStars >= 4.2 && w.balanced >= 1)) {
    rationale.push(
      hard
        ? "Anchored on your high-rated winners, then pushed for taste tags."
        : "High ratings on similar recipes — keeping this dial-in close to your winners.",
    );
  }

  if (!rationale.length) {
    rationale.push(
      `Learned from ${ratings.length} ratings (avg ${avgStars.toFixed(1)}★) — minor stability pass.`,
    );
  }

  next.grindSize = grind;
  next.brewTempC = temp;
  next.doseGrams = roundDose(next.doseGrams);
  next.yieldGrams = Math.round(yieldG);
  next.ratio = round1(next.yieldGrams / Math.max(next.doseGrams, 0.1));
  next.preInfusion = piOn;
  next.preInfusionBar = piBar;
  next.preInfusionSec = piSec;
  next.targetTimeSecMin = timeMin;
  next.targetTimeSecMax = timeMax;
  next.id = `tweaked-${Date.now()}`;

  return { recipe: next, rationale, model: "brewsense-dial-v1" };
}

/**
 * Build a "Suggested for you" recipe for a drink:
 * 1) bag dial (roast / process / acidity / decaf) when a coffee is selected
 * 2) best-rated starter style + winning snapshots
 * 3) aggressive taste-tag corrections
 */
export function buildSuggestedRecipe(
  drink: MerakiRecipe["drink"],
  starters: MerakiRecipe[],
  ratings: RecipeRating[],
  coffee: CatalogCoffee | null = null,
  personal: PersonalBean | null = null,
): MerakiRecipe {
  const forDrink = starters.filter((s) => s.drink === drink);
  const classic =
    forDrink.find((s) => (s.starterId ?? s.id).includes("classic")) ??
    forDrink[0];

  let best = classic;
  let bestScore = -1;
  for (const s of forDrink) {
    const { avg, count } = averageStars(ratings, s.starterId ?? s.id);
    if (!count) continue;
    const score = avg * Math.log2(count + 1);
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }

  const drinkRatings = ratings
    .filter((r) => r.drink === drink)
    .slice(0, 30);
  const winner = [...drinkRatings]
    .filter((r) => r.stars >= 4)
    .sort((a, b) => b.stars - a.stars || b.createdAt.localeCompare(a.createdAt))[0];

  const hasBag = !!(coffee || personal);
  // Seed from specialty dial when a bag is locked; else from rated starter style.
  let base: MerakiRecipe = hasBag
    ? suggestRecipe(drink, coffee, personal)
    : { ...best };

  if (hasBag && best) {
    // Keep milk / cup style from the preferred starter while bean owns extraction.
    base = adaptRecipeForBean(
      {
        ...best,
        roastLevel: base.roastLevel,
        doseGrams: base.doseGrams,
        grindSize: base.grindSize,
        yieldGrams: base.yieldGrams,
        brewTempC: base.brewTempC,
        ratio: base.ratio,
        targetTimeSecMin: base.targetTimeSecMin,
        targetTimeSecMax: base.targetTimeSecMax,
        preInfusion: base.preInfusion,
        preInfusionBar: base.preInfusionBar,
        preInfusionSec: base.preInfusionSec,
        groupHeadTempC: base.groupHeadTempC,
      },
      coffee,
      personal,
    );
  }

  if (winner?.snapshot) {
    const snap = winner.snapshot;
    // Ratings nudge grind/temp/yield but don't erase bag roast dials.
    const bagWeight = hasBag ? 0.65 : 0.5;
    const rateWeight = 1 - bagWeight;
    base = {
      ...base,
      doseGrams: hasBag ? base.doseGrams : snap.doseGrams,
      grindSize: Math.round(
        base.grindSize * bagWeight + snap.grindSize * rateWeight,
      ),
      yieldGrams: Math.round(
        base.yieldGrams * bagWeight + snap.yieldGrams * rateWeight,
      ),
      brewTempC: Math.round(
        base.brewTempC * bagWeight + snap.brewTempC * rateWeight,
      ),
      preInfusion: hasBag ? base.preInfusion : snap.preInfusion,
      preInfusionBar: hasBag ? base.preInfusionBar : snap.preInfusionBar,
      preInfusionSec: Math.round(
        base.preInfusionSec * bagWeight + snap.preInfusionSec * rateWeight,
      ),
    };
    base.ratio = round1(base.yieldGrams / Math.max(base.doseGrams, 0.1));
  }

  const pool = relevantRatings(ratings, { ...base, drink });
  const advice = applyDialModel(base, pool, "aggressive");
  const hints = beanDialHints(coffee, personal);
  const beanName =
    personal?.name ||
    (coffee ? `${coffee.name} · ${coffee.country}` : null);
  const latest = drinkRatings[0];

  // After a rating, the Suggested slot is the next shot to try — not a repeat
  // of the dial that was just rated.
  if (latest) {
    const ratedKey = shotKey(latest.snapshot);
    const candidates = chooseNextStyle(forDrink, latest);
    let chosen = candidates[0] ?? best ?? classic;
    let nextRecipe = chosen
      ? recipeFromStyle(chosen, drink, ratings, coffee, personal)
      : advice.recipe;
    for (const style of candidates) {
      const built = recipeFromStyle(style, drink, ratings, coffee, personal);
      if (shotKey(built) !== ratedKey) {
        chosen = style;
        nextRecipe = built;
        break;
      }
    }
    if (shotKey(nextRecipe) === ratedKey) {
      nextRecipe = {
        ...nextRecipe,
        grindSize: clamp(
          nextRecipe.grindSize + (latest.stars <= 3 ? -1 : 1),
          8,
          20,
        ),
      };
    }
    const styleName = chosen?.beanLabel ?? "next dial";
    const notes = [
      `Next shot from your ${ratingPhrase(latest)} rating`,
      styleName,
    ].join(" · ");
    return {
      ...nextRecipe,
      id: `suggested-${drink}`,
      starterId: `suggested-${drink}`,
      suggestedStyleId: chosen?.starterId ?? chosen?.id,
      drink,
      beanLabel: `Suggested · ${styleName}`,
      roastLevel: nextRecipe.roastLevel,
      tastingNotes: notes,
      doseGrams: roundDose(nextRecipe.doseGrams),
      yieldGrams: Math.round(nextRecipe.yieldGrams),
      ratio: round1(nextRecipe.yieldGrams / Math.max(nextRecipe.doseGrams, 0.1)),
      avgRating: averageStars(ratings, `suggested-${drink}`).avg,
      ratingCount: averageStars(ratings, `suggested-${drink}`).count,
    };
  }

  const notes = [
    ...(hints.length ? hints.slice(0, 2) : []),
    hasBag
      ? "Bag dial first — rate shots to personalize further"
      : "Rate a few shots — this slot will evolve from your taste tags",
  ].join(" · ");

  return {
    ...advice.recipe,
    id: `suggested-${drink}`,
    starterId: `suggested-${drink}`,
    drink,
    beanLabel: beanName ? `Suggested · ${beanName}` : "Suggested",
    roastLevel: advice.recipe.roastLevel,
    tastingNotes: notes,
    avgRating: averageStars(ratings, `suggested-${drink}`).avg,
    ratingCount: averageStars(ratings, `suggested-${drink}`).count,
  };
}

function shotKey(shot: {
  doseGrams: number;
  grindSize: number;
  yieldGrams: number;
  brewTempC: number;
  preInfusion: boolean;
  preInfusionBar: number;
  preInfusionSec: number;
}): string {
  return [
    shot.doseGrams,
    shot.grindSize,
    shot.yieldGrams,
    shot.brewTempC,
    shot.preInfusion ? 1 : 0,
    shot.preInfusionBar,
    shot.preInfusionSec,
  ].join("|");
}

function styleText(recipe: MerakiRecipe): string {
  return `${recipe.beanLabel} ${recipe.starterId ?? recipe.id}`.toLowerCase();
}

/** Style the next suggestion should try, from the shot just rated. */
function styleMatchers(latest: RecipeRating): ((recipe: MerakiRecipe) => boolean)[] {
  const tags = latest.tags;
  const wantsMoreExtraction =
    tags.includes("sour") || tags.includes("muted");
  const wantsShorter =
    tags.includes("bitter") || tags.includes("weak");
  if (wantsMoreExtraction) {
    return [
      (s) => /bright|lungo|long shot|light cup|long ratio/.test(styleText(s)),
      (s) => /long pi|long pre|soft long|velvety|assertive/.test(styleText(s)),
    ];
  }
  if (wantsShorter) {
    return [
      (s) => /short|ristretto|strong|dry foam|cortado/.test(styleText(s)),
    ];
  }
  if (tags.includes("harsh")) {
    return [
      (s) => /long pi|long pre|soft long|velvety|assertive/.test(styleText(s)),
    ];
  }
  return [];
}

function rotateStyle(
  forDrink: MerakiRecipe[],
  latest: RecipeRating,
): MerakiRecipe[] {
  if (!forDrink.length) return [];
    const ratedId = latest.styleId ?? latest.starterId ?? latest.recipeId;
    const idx = forDrink.findIndex((s) => (s.starterId ?? s.id) === ratedId);
  // A suggested slot has no starter index — start after the first style so the
  // next card is not the same classic dial that suggestion was built from.
  const start = idx >= 0 ? idx : 0;
  const ordered: MerakiRecipe[] = [];
  for (let step = 1; step <= forDrink.length; step++) {
    ordered.push(forDrink[(start + step) % forDrink.length]);
  }
  return ordered;
}

function chooseNextStyle(
  forDrink: MerakiRecipe[],
  latest: RecipeRating,
): MerakiRecipe[] {
  const preferred: MerakiRecipe[] = [];
  const seen = new Set<string>();
  const add = (recipe: MerakiRecipe | undefined) => {
    if (!recipe) return;
    const id = recipe.starterId ?? recipe.id;
    if (seen.has(id)) return;
    seen.add(id);
    preferred.push(recipe);
  };
  for (const match of styleMatchers(latest)) {
    for (const starter of forDrink) {
      const ratedStyle = latest.styleId ?? latest.starterId ?? latest.recipeId;
      if ((starter.starterId ?? starter.id) === ratedStyle) {
        continue;
      }
      if (match(starter)) add(starter);
    }
  }
  for (const starter of rotateStyle(forDrink, latest)) add(starter);
  return preferred;
}

function ratingPhrase(latest: RecipeRating): string {
  const taste = latest.tags.length ? ` ${latest.tags.join(", ")}` : "";
  return `${latest.stars}★${taste}`;
}

function recipeFromStyle(
  style: MerakiRecipe,
  drink: MerakiRecipe["drink"],
  ratings: RecipeRating[],
  coffee: CatalogCoffee | null,
  personal: PersonalBean | null,
): MerakiRecipe {
  const hasBag = !!(coffee || personal);
  let base: MerakiRecipe = hasBag
    ? adaptRecipeForBean(style, coffee, personal)
    : { ...style };
  const pool = relevantRatings(ratings, { ...base, drink });
  const advice = applyDialModel(base, pool, "aggressive");
  return advice.recipe;
}

export function averageStars(ratings: RecipeRating[], recipeId: string): {
  avg: number;
  count: number;
} {
  const mine = ratings.filter(
    (r) => r.recipeId === recipeId || r.starterId === recipeId,
  );
  if (!mine.length) return { avg: 0, count: 0 };
  return {
    avg: mine.reduce((s, r) => s + r.stars, 0) / mine.length,
    count: mine.length,
  };
}
