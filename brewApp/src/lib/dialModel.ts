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
  UsedDial,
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
    const starBias = r.stars <= 2.5 ? 1.6 : r.stars <= 3.5 ? 1.2 : 1.0;
    for (const t of r.tags) w[t] += starBias;
    if (r.stars >= 4 && r.tags.length === 0) w.balanced += 1;
  }
  return w;
}

/** Ratings for this drink only, so another drink cannot rewrite an unrated dial. */
export function relevantRatings(
  all: RecipeRating[],
  recipe: MerakiRecipe,
): RecipeRating[] {
  return all.filter((r) => r.drink === recipe.drink).slice(0, 40);
}

/**
 * Tweak a recipe from taste feedback.
 * Sour → finer, hotter, longer yield
 * Bitter → coarser, cooler, shorter yield
 * Weak → finer or less yield
 * Harsh → longer 3 bar pre-infusion, within the Gen 2 5–15 s range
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
    grind = clamp(grind - step, 1, 45);
    temp = clamp(temp + step, 88, 96);
    yieldG = Math.round(yieldG + yieldStep);
    timeMin = clamp(timeMin + (hard ? 2 : 0), 18, 40);
    timeMax = clamp(timeMax + (hard ? 3 : 0), 22, 45);
    rationale.push(
      hard
        ? "Your sour tags → stronger push: finer grind, hotter, longer yield."
        : "Recent shots rated sour → finer grind, +1°C, longer yield.",
    );
  } else if (w.bitter > w.sour && w.bitter >= threshold) {
    grind = clamp(grind + step, 1, 45);
    temp = clamp(temp - step, 88, 96);
    yieldG = Math.round(Math.max(next.doseGrams * 1.7, yieldG - yieldStep));
    timeMin = clamp(timeMin - (hard ? 2 : 0), 18, 40);
    timeMax = clamp(timeMax - (hard ? 2 : 0), 22, 45);
    rationale.push(
      hard
        ? "Your bitter tags → stronger push: coarser grind, cooler, shorter yield."
        : "Recent shots rated bitter → coarser grind, −1°C, shorter yield.",
    );
  }

  if (w.weak >= threshold) {
    grind = clamp(grind - step, 1, 45);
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
    piSec = clamp(piSec + piStep, 5, 15);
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
  used: UsedDial | null = null,
  grindSeed: number | null = null,
  bagId: string | null = null,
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
    .filter((r) => r.drink === drink && (r.bagId ?? null) === bagId)
    .slice(0, 30);
  const latestRated = drinkRatings[0];
  const hasBag = !!(coffee || personal);
  // A tweak made after the last rating is the shot they are about to pull.
  if (used && (!latestRated || used.updatedAt > latestRated.createdAt)) {
    const anchored = applyUsedDial(
      hasBag ? suggestRecipe(drink, coffee, personal) : { ...(best ?? classic) },
      used,
    );
    return {
      ...anchored,
      id: `suggested-${drink}`,
      starterId: `suggested-${drink}`,
      drink,
      beanLabel: "Suggested · your settings",
      tastingNotes:
        "Using the settings you set. Rate this shot and the next one starts from these.",
      avgRating: averageStars(ratings, `suggested-${drink}`).avg,
      ratingCount: averageStars(ratings, `suggested-${drink}`).count,
    };
  }
  const winner = [...drinkRatings]
    .filter((r) => r.stars >= 4)
    .sort((a, b) => b.stars - a.stars || b.createdAt.localeCompare(a.createdAt))[0];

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
    const chosen = candidates[0] ?? best ?? classic;
    let nextRecipe = nextShotFromUsed(latest, chosen);
    if (shotKey(nextRecipe) === ratedKey) {
      nextRecipe = {
        ...nextRecipe,
        yieldGrams: Math.round(nextRecipe.yieldGrams + 2),
      };
      nextRecipe.ratio = round1(
        nextRecipe.yieldGrams / Math.max(nextRecipe.doseGrams, 0.1),
      );
    }
    const styleName = chosen?.beanLabel ?? "next dial";
    const notes = [
      `Next shot from the settings you used`,
      ratingPhrase(latest),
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

  const hintLines = (hints.length ? hints.slice(0, 2) : []).filter(
    (hint) => grindSeed == null || !hint.startsWith("Gen 2 grind start"),
  );
  const notes = [
    ...hintLines,
    grindSeed != null
      ? `Grind ${grindSeed} from the last shot you set`
      : null,
    hasBag
      ? "Bag dial first — rate shots to personalize further"
      : "Rate a few shots — this slot will evolve from your taste tags",
  ]
    .filter(Boolean)
    .join(" · ");

  const seededGrind =
    grindSeed == null ? advice.recipe.grindSize : clamp(Math.round(grindSeed), 1, 45);

  return {
    ...advice.recipe,
    grindSize: seededGrind,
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

/** Copy the dial the user set onto a recipe, keeping ratio in sync. */
export function applyUsedDial(recipe: MerakiRecipe, used: UsedDial): MerakiRecipe {
  const doseGrams = roundDose(used.doseGrams);
  const yieldGrams = Math.round(used.yieldGrams);
  return {
    ...recipe,
    doseGrams,
    grindSize: clamp(Math.round(used.grindSize), 1, 45),
    yieldGrams,
    brewTempC: clamp(Math.round(used.brewTempC), 85, 96),
    ratio: round1(yieldGrams / Math.max(doseGrams, 0.1)),
    preInfusion: used.preInfusion,
    preInfusionBar: used.preInfusionBar === 4 ? 4 : 3,
    preInfusionSec: clamp(Math.round(used.preInfusionSec), 5, 15),
    milkGrams: used.milkGrams ?? recipe.milkGrams,
    milkTempC: used.milkTempC ?? recipe.milkTempC,
    steamLevel: used.steamLevel ?? recipe.steamLevel,
    hotWaterGrams: used.hotWaterGrams ?? recipe.hotWaterGrams,
  };
}

export function usedDialFromRecipe(recipe: MerakiRecipe, updatedAt: string): UsedDial {
  return {
    doseGrams: roundDose(recipe.doseGrams),
    grindSize: clamp(Math.round(recipe.grindSize), 1, 45),
    yieldGrams: Math.round(recipe.yieldGrams),
    brewTempC: clamp(Math.round(recipe.brewTempC), 85, 96),
    preInfusion: recipe.preInfusion,
    preInfusionBar: recipe.preInfusionBar,
    preInfusionSec: clamp(Math.round(recipe.preInfusionSec), 5, 15),
    milkGrams: recipe.milkGrams,
    milkTempC: recipe.milkTempC,
    steamLevel: recipe.steamLevel,
    hotWaterGrams: recipe.hotWaterGrams,
    updatedAt,
  };
}

/**
 * Next shot starts from the dial that was just pulled, then moves one step
 * from that rating. Grind stays on the user's number unless taste asks for a change.
 */
function nextShotFromUsed(
  latest: RecipeRating,
  style: MerakiRecipe | undefined,
): MerakiRecipe {
  const snap = latest.snapshot;
  const base: MerakiRecipe = {
    ...(style ?? {
      id: "used",
      drink: latest.drink,
      beanLabel: "Next shot",
      roastLevel: latest.roastLevel,
      tastingNotes: "",
      doseGrams: snap.doseGrams,
      grindSize: snap.grindSize,
      yieldGrams: snap.yieldGrams,
      brewTempC: snap.brewTempC,
      ratio: snap.yieldGrams / Math.max(snap.doseGrams, 0.1),
      targetTimeSecMin: 25,
      targetTimeSecMax: 35,
      preInfusion: snap.preInfusion,
      preInfusionBar: snap.preInfusionBar,
      preInfusionSec: snap.preInfusionSec,
      groupHeadTempC: 93,
      grindMode: "auto",
      brewMode: "auto",
    }),
    doseGrams: roundDose(snap.doseGrams),
    grindSize: clamp(Math.round(snap.grindSize), 1, 45),
    yieldGrams: Math.round(snap.yieldGrams),
    brewTempC: clamp(Math.round(snap.brewTempC), 85, 96),
    preInfusion: snap.preInfusion,
    preInfusionBar: snap.preInfusionBar,
    preInfusionSec: clamp(Math.round(snap.preInfusionSec), 5, 15),
  };
  base.ratio = round1(base.yieldGrams / Math.max(base.doseGrams, 0.1));

  const tags = latest.tags;
  const wantsMore = tags.includes("sour") || tags.includes("muted");
  const wantsLess = tags.includes("bitter") || tags.includes("weak");
  let grind = base.grindSize;
  let temp = base.brewTempC;
  let yieldG = base.yieldGrams;
  let piSec = base.preInfusionSec;
  let piOn = base.preInfusion;
  let piBar = base.preInfusionBar;

  if (wantsMore && !wantsLess) {
    grind = clamp(grind - 1, 1, 45);
    temp = clamp(temp + 1, 85, 96);
    yieldG = Math.round(yieldG + 2);
  } else if (wantsLess && !wantsMore) {
    grind = clamp(grind + 1, 1, 45);
    temp = clamp(temp - 1, 85, 96);
    yieldG = Math.round(Math.max(base.doseGrams * 1.7, yieldG - 2));
  } else if (tags.includes("harsh")) {
    piOn = true;
    piBar = 3;
    piSec = clamp(piSec + 3, 5, 15);
    temp = clamp(temp - 1, 85, 96);
  } else if (latest.stars <= 3) {
    grind = clamp(grind - 1, 1, 45);
  }

  return {
    ...base,
    grindSize: grind,
    brewTempC: temp,
    yieldGrams: yieldG,
    preInfusion: piOn,
    preInfusionBar: piBar,
    preInfusionSec: piSec,
    ratio: round1(yieldG / Math.max(base.doseGrams, 0.1)),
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
      (s) => /bright|lungo|long shot|light cup|long ratio|longer yield|longer flat|longer americano/.test(styleText(s)),
      (s) => /long-pi|long-shot|hot-pi|velvety|soft milk|hot shot|foam cappuccino/.test(styleText(s)),
    ];
  }
  if (wantsShorter) {
    return [
      (s) => /short|ristretto|strong|dry foam|cortado/.test(styleText(s)),
    ];
  }
  if (tags.includes("harsh")) {
    return [
      (s) => /long-pi|hot-pi|velvety|soft milk|hot shot|foam cappuccino/.test(styleText(s)),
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
