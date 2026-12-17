/**
 * Brewsense dial model — local, open heuristic (no cloud AI).
 * Learns from your star ratings + taste tags to tweak Meraki recipes.
 */
import type {
  MerakiRecipe,
  PreInfusionBar,
  RecipeRating,
  TasteTag,
} from "./types";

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
    yieldG = round1(yieldG + yieldStep);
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
    yieldG = round1(Math.max(next.doseGrams * 1.7, yieldG - yieldStep));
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
    yieldG = round1(Math.max(next.doseGrams * 1.8, yieldG - yieldStep));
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
    yieldG = round1(yieldG + (hard ? 3 : 1));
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
  next.yieldGrams = yieldG;
  next.ratio = round1(yieldG / Math.max(next.doseGrams, 0.1));
  next.preInfusion = piOn;
  next.preInfusionBar = piBar;
  next.preInfusionSec = piSec;
  next.targetTimeSecMin = timeMin;
  next.targetTimeSecMax = timeMax;
  next.id = `tweaked-${Date.now()}`;

  return { recipe: next, rationale, model: "brewsense-dial-v1" };
}

/**
 * Build a "Suggested for you" recipe for a drink: start from your best-rated
 * style (or the classic starter), blend toward winning snapshots, then apply
 * aggressive dial corrections from taste tags.
 */
export function buildSuggestedRecipe(
  drink: MerakiRecipe["drink"],
  starters: MerakiRecipe[],
  ratings: RecipeRating[],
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

  let base: MerakiRecipe = { ...best };
  if (winner?.snapshot) {
    const snap = winner.snapshot;
    base = {
      ...base,
      doseGrams: snap.doseGrams,
      grindSize: Math.round((best.grindSize + snap.grindSize) / 2),
      yieldGrams: round1((best.yieldGrams + snap.yieldGrams) / 2),
      brewTempC: Math.round((best.brewTempC + snap.brewTempC) / 2),
      preInfusion: snap.preInfusion,
      preInfusionBar: snap.preInfusionBar,
      preInfusionSec: Math.round(
        (best.preInfusionSec + snap.preInfusionSec) / 2,
      ),
    };
    base.ratio = round1(base.yieldGrams / Math.max(base.doseGrams, 0.1));
  }

  const pool = relevantRatings(ratings, { ...base, drink });
  const advice = applyDialModel(base, pool, "aggressive");
  const learned = drinkRatings.length > 0;

  return {
    ...advice.recipe,
    id: `suggested-${drink}`,
    starterId: `suggested-${drink}`,
    drink,
    beanLabel: "Suggested for you",
    tastingNotes: learned
      ? advice.rationale[0] ??
        `Tuned from ${drinkRatings.length} of your ${drink} ratings`
      : "Rate a few shots — this slot will evolve from your taste tags",
    avgRating: averageStars(ratings, `suggested-${drink}`).avg,
    ratingCount: averageStars(ratings, `suggested-${drink}`).count,
  };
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
