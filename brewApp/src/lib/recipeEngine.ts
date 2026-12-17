import type {
  CatalogCoffee,
  DrinkKind,
  MerakiRecipe,
  PersonalBean,
  SteamLevel,
} from "./types";

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

function round1(n: number) {
  return Math.round(n * 10) / 10;
}

function inferRoastFromScores(
  coffee: CatalogCoffee | null,
  personal: PersonalBean | null,
): "light" | "medium" | "medium-dark" | "dark" {
  if (personal) return personal.roastLevel;
  if (!coffee) return "medium";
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
  let groupHeadTempC = 93;

  if (roast === "light") {
    grindSize = 12;
    brewTempC = 94;
    ratio = natural ? 2.4 : 2.3;
    targetTimeSecMin = 27;
    targetTimeSecMax = 34;
    preInfusion = true;
    groupHeadTempC = 94;
  } else if (roast === "dark") {
    grindSize = 14;
    brewTempC = 91;
    ratio = 1.9;
    targetTimeSecMin = 23;
    targetTimeSecMax = 28;
    preInfusion = false;
    groupHeadTempC = 91;
  } else if (roast === "medium-dark") {
    grindSize = 13;
    brewTempC = 92;
    ratio = 2.0;
    targetTimeSecMin = 24;
    targetTimeSecMax = 30;
    preInfusion = false;
    groupHeadTempC = 92;
  } else {
    grindSize = 13;
    brewTempC = 92;
    ratio = 2.0;
  }

  // High acidity → slightly finer + hotter + longer
  if (acidity >= 8.4) {
    grindSize = clamp(grindSize - 1, 10, 16);
    brewTempC = clamp(brewTempC + 1, 90, 96);
    ratio = round1(ratio + 0.1);
  }

  const yieldGrams = round1(doseGrams * ratio);
  ratio = round1(yieldGrams / doseGrams);

  const beanLabel =
    personal?.name ||
    (coffee ? `${coffee.name} · ${coffee.country}` : "House espresso");
  const tastingNotes =
    personal?.tastingNotes ||
    (coffee
      ? [
          coffee.country,
          coffee.region,
          coffee.process,
          coffee.variety,
        ]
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
      doseGrams: 18,
      yieldGrams: round1(18 * ratio),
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
