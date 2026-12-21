import type {
  CatalogCoffee,
  DrinkKind,
  MerakiRecipe,
  PersonalBean,
  PreInfusionBar,
  SteamLevel,
} from "./types";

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

  // Gen 2 start: grind 13, pre-infusion 3 bar / 5 s.
  // Published cards change yield and brew temperature by coffee, not grind or PI.
  if (roast === "light") {
    brewTempC = 94;
    ratio = 2.3;
    targetTimeSecMin = 27;
    targetTimeSecMax = 35;
  } else if (roast === "dark") {
    brewTempC = 92;
    ratio = 2.1;
    targetTimeSecMin = 25;
    targetTimeSecMax = 35;
  } else if (roast === "medium-dark") {
    brewTempC = 93;
    ratio = 2.0;
    targetTimeSecMin = 25;
    targetTimeSecMax = 35;
  }

  if (natural && roast !== "light" && roast !== "dark") {
    brewTempC = 93;
    ratio = 2.2;
  }

  const decaf =
    personal?.caffeine === "decaf" ||
    coffee?.caffeine === "decaf" ||
    /decaf/i.test(process) ||
    /decaf/i.test(personal?.name || coffee?.name || "");
  if (decaf) {
    brewTempC = 91;
    ratio = 2.0;
  }

  // Community light-roast card is 18 g to 42 g. 18 × 2.3 rounds to 41, so keep 42.
  const yieldGrams = roast === "light" && !decaf ? 42 : roundGrams(doseGrams * ratio);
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
 * Gen 2 starting hints. Grind stays at 13 until the shot says otherwise.
 * Light / honey / decaf yield and temperature follow published community cards.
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
  const hints: string[] = [
    "Gen 2 grind start 13 — finer if the shot is fast, coarser if it is slow",
    "Pre-infusion start: 3 bar for 5 s, then change one setting if needed",
  ];
  if (roast === "light") {
    hints.push("Light roast card: 18 g to 42 g at 94°C, then dial grind from flow");
  } else if (roast === "dark") {
    hints.push("Dark roast card: 18 g to 38 g at 92°C");
  } else if (roast === "medium-dark") {
    hints.push("Medium-dark card: 18 g to 36 g at 93°C");
  }
  if (natural && roast !== "light" && roast !== "dark") {
    hints.push("Honey-process card: 18 g to 40 g at 93°C");
  }
  if (decaf) hints.push("Decaf card: 18 g to 36 g at 91°C");
  if ((coffee?.acidity ?? 0) >= 8.4) {
    hints.push("If the cup is still sharp, grind one step finer before changing temperature");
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
  const preInfusion = true;
  const preInfusionBar: PreInfusionBar = 3;
  const preInfusionSec = 5;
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
