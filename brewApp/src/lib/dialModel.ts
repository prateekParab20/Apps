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
): DialAdvice {
  const rationale: string[] = [];
  if (!ratings.length) {
    return {
      recipe,
      rationale: ["No ratings yet — using the base Meraki suggestion."],
      model: "brewsense-dial-v1",
    };
  }

  const w = tagWeight(ratings);
  const next = { ...recipe };
  let grind = next.grindSize;
  let temp = next.brewTempC;
  let yieldG = next.yieldGrams;
  let piOn = next.preInfusion;
  let piBar: PreInfusionBar = next.preInfusionBar;
  let piSec = next.preInfusionSec;

  const avgStars =
    ratings.reduce((s, r) => s + r.stars, 0) / Math.max(ratings.length, 1);

  if (w.sour > w.bitter && w.sour >= 0.8) {
    grind = clamp(grind - 1, 8, 20);
    temp = clamp(temp + 1, 88, 96);
    yieldG = round1(yieldG + 2);
    piOn = true;
    piBar = 4;
    piSec = clamp(piSec + 3, 5, 15);
    rationale.push(
      "Recent shots rated sour → finer grind, +1°C, longer yield, 4 bar pre-infusion.",
    );
  } else if (w.bitter > w.sour && w.bitter >= 0.8) {
    grind = clamp(grind + 1, 8, 20);
    temp = clamp(temp - 1, 88, 96);
    yieldG = round1(Math.max(next.doseGrams * 1.7, yieldG - 2));
    piSec = clamp(piSec - 2, 5, 15);
    if (next.roastLevel === "dark" || next.roastLevel === "medium-dark") {
      piOn = false;
      rationale.push(
        "Bitter + darker roast → coarser, cooler, shorter yield, pre-infusion off.",
      );
    } else {
      piBar = 3;
      rationale.push(
        "Recent shots rated bitter → coarser grind, −1°C, shorter yield, gentler PI.",
      );
    }
  }

  if (w.weak >= 0.8) {
    grind = clamp(grind - 1, 8, 20);
    yieldG = round1(Math.max(next.doseGrams * 1.8, yieldG - 2));
    rationale.push("Weak cups → finer grind and slightly tighter brew size.");
  }

  if (w.harsh >= 0.8) {
    piOn = true;
    piBar = 3;
    piSec = clamp(Math.max(piSec, 8), 5, 15);
    temp = clamp(temp - 1, 88, 96);
    rationale.push(
      "Harsh / uneven → 3 bar pre-infusion longer, slightly cooler brew.",
    );
  }

  if (w.muted >= 0.8 && w.sour < 0.5) {
    temp = clamp(temp + 1, 88, 96);
    yieldG = round1(yieldG + 1);
    rationale.push("Muted cups → +1°C and a touch more brew size.");
  }

  if (w.sweet >= 1 || (avgStars >= 4.2 && w.balanced >= 1)) {
    rationale.push(
      "High ratings on similar recipes — keeping this dial-in close to your winners.",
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
  next.id = `tweaked-${Date.now()}`;

  return { recipe: next, rationale, model: "brewsense-dial-v1" };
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
