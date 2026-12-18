import type {
  CatalogCoffee,
  DrinkKind,
  MerakiRecipe,
  PersonalBean,
  PreInfusionBar,
  SteamLevel,
} from "./types";

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

function round1(n: number) {
  return Math.round(n * 10) / 10;
}

/** Dose keeps one decimal, the way a 0.1g scale reads it. */
export function roundDose(n: number) {
  return Math.round(n * 10) / 10;
}

export function formatDose(n: number) {
  return `${roundDose(n).toFixed(1)}g`;
}

/** Yield stays in whole grams. */
export function roundGrams(n: number) {
  return Math.round(n);
}

export function formatGrams(n: number) {
  return `${roundGrams(n)}g`;
}

export function inferRoastFromScores(
  coffee: CatalogCoffee | null,
  personal: PersonalBean | null,
): "light" | "medium" | "medium-dark" | "dark" {
  if (personal) return personal.roastLevel;
  if (!coffee) return "medium";
  if (coffee.roastHint) return coffee.roastHint;
  if (coffee.caffeine === "decaf" || /decaf/i.test(coffee.process)) {
    return "medium";
  }
  const acidity = coffee.acidity ?? 7.5;
  const body = coffee.body ?? 7.5;
  if (acidity >= 8.3 && body <= 8.0) return "light";
  if (body >= 8.3 && acidity <= 7.8) return "dark";
  if (body >= 8.0) return "medium-dark";
  return "medium";
}

function isNatural(process: string) {
  return /natural|dry|honey/i.test(process);
}

/** Suggest a full Meraki dial-in from bean profile + drink. */
export function suggestRecipe(
  drink: DrinkKind,
  coffee: CatalogCoffee | null,
  personal: PersonalBean | null,
): MerakiRecipe {
  const roast = inferRoastFromScores(coffee, personal);
  const process = personal?.process || coffee?.process || "";
  const acidity = coffee?.acidity ?? (roast === "light" ? 8.4 : 7.6);
  const natural = isNatural(process);

  let doseGrams = 18;
  let grindSize = 13;
  let brewTempC = 92;
  let ratio = 2.0;
  let targetTimeSecMin = 25;
  let targetTimeSecMax = 32;
  let preInfusion = true;
  let preInfusionBar: PreInfusionBar = 3;
  let preInfusionSec = 5;
  let groupHeadTempC = 93;

  if (roast === "light") {
    grindSize = 12;
    brewTempC = 94;
    ratio = natural ? 2.4 : 2.3;
    targetTimeSecMin = 27;
    targetTimeSecMax = 34;
    preInfusion = true;
    preInfusionBar = 4;
    preInfusionSec = 10;
    groupHeadTempC = 94;
  } else if (roast === "dark") {
    grindSize = 12;
    brewTempC = 91;
    ratio = 1.9;
    targetTimeSecMin = 23;
    targetTimeSecMax = 28;
    preInfusion = false;
    preInfusionBar = 3;
    preInfusionSec = 5;
    groupHeadTempC = 91;
  } else if (roast === "medium-dark") {
    grindSize = 13;
    brewTempC = 92;
    ratio = 2.0;
    targetTimeSecMin = 24;
    targetTimeSecMax = 30;
    preInfusion = true;
    preInfusionBar = 3;
    preInfusionSec = 5;
    groupHeadTempC = 92;
  } else {
    grindSize = 13;
    brewTempC = 92;
    ratio = 2.0;
    preInfusionSec = 5;
  }

  if (acidity >= 8.4) {
    grindSize = clamp(grindSize - 1, 10, 16);
    brewTempC = clamp(brewTempC + 1, 90, 96);
    ratio = round1(ratio + 0.1);
    preInfusion = true;
    preInfusionBar = 4;
    preInfusionSec = clamp(preInfusionSec + 2, 5, 15);
  }

  if (natural && roast !== "dark") {
    preInfusionSec = clamp(preInfusionSec + 2, 5, 15);
  }

  const decaf =
    personal?.caffeine === "decaf" ||
    coffee?.caffeine === "decaf" ||
    /decaf/i.test(process) ||
    /decaf/i.test(personal?.name || coffee?.name || "");
  if (decaf) {
    // Decaf often extracts unevenly / tastes muted — soft longer PI + slight heat.
    brewTempC = clamp(brewTempC + 1, 90, 96);
    preInfusion = true;
    preInfusionSec = clamp(preInfusionSec + 2, 5, 15);
    grindSize = clamp(grindSize - 1, 10, 16);
  }

  const yieldGrams = roundGrams(doseGrams * ratio);
  ratio = round1(yieldGrams / doseGrams);

  const beanLabel =
    personal?.name ||
    (coffee ? `${coffee.name} · ${coffee.country}` : "House espresso");
  const tastingNotes =
    personal?.tastingNotes ||
    (coffee
      ? [coffee.country, coffee.region, coffee.process, coffee.variety]
          .filter(Boolean)
          .join(" · ")
      : "Chocolate, caramel, toasted nuts");

  const base: MerakiRecipe = {
    id: `recipe-${drink}-${Date.now()}`,
    drink,
    beanLabel,
    roastLevel: roast,
    tastingNotes,
    doseGrams,
    grindSize,
    yieldGrams,
    brewTempC,
    ratio,
    targetTimeSecMin,
    targetTimeSecMax,
    preInfusion,
    preInfusionBar,
    preInfusionSec,
    groupHeadTempC,
    grindMode: "auto",
    brewMode: "auto",
  };

  if (drink === "latte") {
    return {
      ...base,
      milkTempC: 58,
      steamLevel: "medium" as SteamLevel,
      milkGrams: 180,
      cupSize: "M",
      steamMode: "auto",
    };
  }
  if (drink === "cappuccino") {
    return {
      ...base,
      milkTempC: 62,
      steamLevel: "strong" as SteamLevel,
      milkGrams: 140,
      cupSize: "M",
      steamMode: "auto",
    };
  }
  if (drink === "flat_white") {
    return {
      ...base,
      milkTempC: 55,
      steamLevel: "mild" as SteamLevel,
      milkGrams: 120,
      cupSize: "S",
      steamMode: "auto",
    };
  }
  if (drink === "americano") {
    return {
      ...base,
      hotWaterGrams: 120,
      cupSize: "L",
    };
  }
  return base;
}

export const DRINK_LABELS: Record<DrinkKind, string> = {
  espresso: "Espresso",
  latte: "Latte",
  cappuccino: "Cappuccino",
  flat_white: "Flat white",
  americano: "Americano",
};

export function formatRatio(ratio: number) {
  return `1:${ratio.toFixed(1)}`;
}

export function formatPreInfusion(r: MerakiRecipe): string {
  if (!r.preInfusion) return "Off";
  return `${r.preInfusionBar} bar · ${r.preInfusionSec}s`;
}

/**
 * Bean → extraction heuristics (specialty espresso practice):
 * - Light roast: denser / less soluble → finer, hotter, longer ratio & PI, longer shot
 * - Dark roast: more soluble → coarser, cooler, shorter ratio/time; PI often off
 * - Natural/honey: more fines / fruit → longer gentler PI
 * - High acidity cup scores → hotter + finer + 4 bar PI
 * - Decaf: often muted / uneven → slightly hotter, longer soft PI
 * - Blend (multi-origin label): keep closer to classic 1:2; SO light pushes long ratio
 */
export function beanDialHints(
  coffee: CatalogCoffee | null,
  personal: PersonalBean | null,
): string[] {
  if (!coffee && !personal) return [];
  const roast = inferRoastFromScores(coffee, personal);
  const process = personal?.process || coffee?.process || "";
  const natural = isNatural(process);
  const decaf =
    personal?.caffeine === "decaf" ||
    coffee?.caffeine === "decaf" ||
    /decaf/i.test(process) ||
    /decaf/i.test(personal?.name || coffee?.name || "");
  const hints: string[] = [];
  if (roast === "light") {
    hints.push("Light roast → finer, hotter, longer yield & pre-infusion");
  } else if (roast === "dark") {
    hints.push("Dark roast → coarser, cooler, shorter shot; PI often off");
  } else if (roast === "medium-dark") {
    hints.push("Medium-dark → classic dial with a touch cooler");
  }
  if (natural) hints.push("Natural/honey process → longer soft pre-infusion");
  if (decaf) hints.push("Decaf → slightly hotter + longer gentle PI");
  if ((coffee?.acidity ?? 0) >= 8.4) {
    hints.push("High acidity cup → hotter, finer, 4 bar PI");
  }
  return hints;
}

/** Overlay bag-driven dial offsets onto a starter / style template. */
export function adaptRecipeForBean(
  recipe: MerakiRecipe,
  coffee: CatalogCoffee | null,
  personal: PersonalBean | null,
): MerakiRecipe {
  if (!coffee && !personal) return recipe;

  const bean = suggestRecipe(recipe.drink, coffee, personal);
  // Keep style name from the starter; take extraction from bean dial + style blend.
  const grindSize = Math.round((recipe.grindSize + bean.grindSize) / 2);
  const brewTempC = Math.round((recipe.brewTempC + bean.brewTempC) / 2);
  const yieldGrams = roundGrams((recipe.yieldGrams + bean.yieldGrams) / 2);
  const doseGrams = roundDose(bean.doseGrams || recipe.doseGrams);
  const preInfusion = bean.preInfusion || recipe.preInfusion;
  const preInfusionBar =
    bean.preInfusionBar === 4 || recipe.preInfusionBar === 4 ? 4 : 3;
  const preInfusionSec = clamp(
    Math.round((recipe.preInfusionSec + bean.preInfusionSec) / 2),
    5,
    15,
  );
  const targetTimeSecMin = Math.round(
    (recipe.targetTimeSecMin + bean.targetTimeSecMin) / 2,
  );
  const targetTimeSecMax = Math.round(
    (recipe.targetTimeSecMax + bean.targetTimeSecMax) / 2,
  );

  return {
    ...recipe,
    ...((recipe.drink === "latte" ||
      recipe.drink === "cappuccino" ||
      recipe.drink === "flat_white") && {
      milkTempC: bean.milkTempC ?? recipe.milkTempC,
      steamLevel: bean.steamLevel ?? recipe.steamLevel,
      milkGrams: recipe.milkGrams ?? bean.milkGrams,
    }),
    ...(recipe.drink === "americano" && {
      hotWaterGrams: recipe.hotWaterGrams ?? bean.hotWaterGrams,
    }),
    roastLevel: bean.roastLevel,
    doseGrams,
    grindSize,
    yieldGrams,
    brewTempC,
    ratio: round1(yieldGrams / Math.max(doseGrams, 0.1)),
    targetTimeSecMin,
    targetTimeSecMax,
    preInfusion,
    preInfusionBar: preInfusionBar as PreInfusionBar,
    preInfusionSec,
    groupHeadTempC: bean.groupHeadTempC,
  };
}

/** Prefer starters whose roast band matches the bag. */
export function roastAffinity(
  starterRoast: string,
  bagRoast: string,
): number {
  if (starterRoast === bagRoast) return 3;
  const order = ["light", "medium", "medium-dark", "dark"];
  const a = order.indexOf(starterRoast);
  const b = order.indexOf(bagRoast);
  if (a < 0 || b < 0) return 1;
  const d = Math.abs(a - b);
  if (d === 1) return 2;
  return 0;
}
