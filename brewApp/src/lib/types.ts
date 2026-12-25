export type DrinkKind =
  | "espresso"
  | "latte"
  | "cappuccino"
  | "flat_white"
  | "americano";

export type SteamLevel = "mild" | "medium" | "strong";
export type GrindMode = "auto" | "manual";
export type PreInfusionBar = 3 | 4;
export type RoastLevel = "light" | "medium" | "medium-dark" | "dark";

export type CaffeineKind = "caf" | "decaf" | "unknown";

export interface CatalogCoffee {
  id: string;
  source: "cqi" | "off" | "specialty" | "personal";
  name: string;
  /** Retail / roaster brand */
  brand?: string;
  country: string;
  region: string;
  variety: string;
  process: string;
  altitudeMean: number | null;
  harvestYear: string;
  aroma: number | null;
  flavor: number | null;
  aftertaste: number | null;
  acidity: number | null;
  body: number | null;
  balance: number | null;
  sweetness: number | null;
  totalCupPoints: number;
  caffeine?: CaffeineKind;
  barcode?: string;
  /** When known from specialty catalog */
  roastHint?: RoastLevel;
  aliases?: string[];
  url?: string;
}

export interface PersonalBean {
  id: string;
  name: string;
  roaster: string;
  origin: string;
  process: string;
  roastLevel: RoastLevel;
  tastingNotes: string;
  openedAt: string;
  barcode?: string;
  photoDataUrl?: string;
  matchedCatalogId?: string;
  caffeine?: CaffeineKind;
  /** Keep suggesting against this bag until user changes it */
  activeBag?: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Full Meraki dial-in — every brew setting the machine exposes for a shot. */
export interface MerakiRecipe {
  id: string;
  drink: DrinkKind;
  beanLabel: string;
  roastLevel: string;
  tastingNotes: string;
  /** Dose / ground weight (g) */
  doseGrams: number;
  /** Meraki grind lever number */
  grindSize: number;
  /** Brew size / yield (g) */
  yieldGrams: number;
  /** Brew / extract temperature (°C) */
  brewTempC: number;
  /** dose:yield */
  ratio: number;
  targetTimeSecMin: number;
  targetTimeSecMax: number;
  /** Pre-infusion on/off (Meraki Settings) */
  preInfusion: boolean;
  /** Meraki selectable pre-infusion pressure */
  preInfusionBar: PreInfusionBar;
  /** Meraki pre-infusion duration 5–15 s */
  preInfusionSec: number;
  groupHeadTempC: number;
  milkTempC?: number;
  steamLevel?: SteamLevel;
  milkGrams?: number;
  cupSize?: "S" | "M" | "L";
  hotWaterGrams?: number;
  grindMode: GrindMode;
  brewMode: GrindMode;
  steamMode?: GrindMode;
  savedAt?: string;
  /** Starter pack id when from curated library */
  starterId?: string;
  /** Style the current Suggested card was built from, after a rating */
  suggestedStyleId?: string;
  /** Average user rating 1–5 when shown in lists */
  avgRating?: number;
  ratingCount?: number;
}

/** Dial the user actually set on the machine, kept per bag and drink. */
export interface UsedDial {
  doseGrams: number;
  grindSize: number;
  yieldGrams: number;
  brewTempC: number;
  preInfusion: boolean;
  preInfusionBar: PreInfusionBar;
  preInfusionSec: number;
  milkGrams?: number;
  milkTempC?: number;
  steamLevel?: SteamLevel;
  hotWaterGrams?: number;
  updatedAt: string;
}

export type TasteTag =
  | "balanced"
  | "sour"
  | "bitter"
  | "weak"
  | "harsh"
  | "sweet"
  | "muted";

export interface RecipeRating {
  id: string;
  recipeId: string;
  starterId?: string;
  /** Style id when the rated card was a Suggested recipe */
  styleId?: string;
  stars: number;
  tags: TasteTag[];
  note: string;
  drink: DrinkKind;
  roastLevel: string;
  /** Bag that was active when the shot was rated. */
  bagId?: string | null;
  snapshot: {
    doseGrams: number;
    grindSize: number;
    yieldGrams: number;
    brewTempC: number;
    preInfusion: boolean;
    preInfusionBar: PreInfusionBar;
    preInfusionSec: number;
    milkGrams?: number;
    milkTempC?: number;
    steamLevel?: SteamLevel;
    hotWaterGrams?: number;
  };
  createdAt: string;
}

export type TabId = "brew" | "beans" | "library" | "scan" | "tag";
