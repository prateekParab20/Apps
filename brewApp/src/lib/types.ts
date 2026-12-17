export type DrinkKind =
  | "espresso"
  | "latte"
  | "cappuccino"
  | "flat_white"
  | "americano";

export type SteamLevel = "mild" | "medium" | "strong";
export type GrindMode = "auto" | "manual";

export interface CatalogCoffee {
  id: string;
  source: "cqi" | "personal";
  name: string;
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
}

export interface PersonalBean {
  id: string;
  name: string;
  roaster: string;
  origin: string;
  process: string;
  roastLevel: "light" | "medium" | "medium-dark" | "dark";
  tastingNotes: string;
  openedAt: string;
  barcode?: string;
  photoDataUrl?: string;
  matchedCatalogId?: string;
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
  preInfusion: boolean;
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
}

export type TabId = "brew" | "beans" | "library" | "scan" | "tag";

export interface AppState {
  activeCatalogId: string | null;
  activePersonalId: string | null;
  activeDrink: DrinkKind;
  draftRecipe: MerakiRecipe | null;
  tagRecipeId: string | null;
}
