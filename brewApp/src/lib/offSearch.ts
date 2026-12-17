import type { CatalogCoffee } from "./types";

export type CaffeineFilter = "all" | "caf" | "decaf";

interface OffProduct {
  code?: string;
  product_name?: string;
  product_name_en?: string;
  brands?: string;
  labels_tags?: string[];
  categories_tags?: string[];
  countries_tags?: string[];
  origins?: string;
  ingredients_text?: string;
}

function isDecaf(p: OffProduct): boolean {
  const blob = [
    p.product_name,
    p.product_name_en,
    p.brands,
    ...(p.labels_tags ?? []),
    ...(p.categories_tags ?? []),
    p.ingredients_text,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return /decaf|decaffein|sans caf[eé]ine|sin cafeína|entkoffein/.test(blob);
}

function countryFrom(p: OffProduct): string {
  const tag = (p.countries_tags ?? []).find((t) => t.startsWith("en:"));
  if (tag) {
    return tag
      .slice(3)
      .split("-")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  }
  if (p.origins?.trim()) return p.origins.trim().slice(0, 48);
  return "";
}

export function offToCatalog(p: OffProduct): CatalogCoffee | null {
  const name = (p.product_name_en || p.product_name || "").trim();
  if (!name || !p.code) return null;
  const brand = (p.brands || "").split(",")[0]?.trim() || "";
  const decaf = isDecaf(p);
  return {
    id: `off-${p.code}`,
    source: "off",
    name,
    brand,
    country: countryFrom(p),
    region: brand,
    variety: "",
    process: decaf ? "Decaf" : "Unknown",
    altitudeMean: null,
    harvestYear: "",
    aroma: null,
    flavor: null,
    aftertaste: null,
    acidity: null,
    body: null,
    balance: null,
    sweetness: null,
    totalCupPoints: 0,
    caffeine: decaf ? "decaf" : "caf",
    barcode: p.code,
  };
}

/**
 * Live retail coffee search via Open Food Facts (free, no API key).
 * Covers packaged caf + decaf beans / ground / pods worldwide.
 */
export async function searchOpenFoodFacts(
  query: string,
  caffeine: CaffeineFilter = "all",
  signal?: AbortSignal,
): Promise<CatalogCoffee[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const terms =
    caffeine === "decaf" && !/decaf/i.test(q) ? `${q} decaf` : q;

  const params = new URLSearchParams({
    search_terms: terms,
    search_simple: "1",
    action: "process",
    json: "1",
    page_size: "40",
    fields:
      "code,product_name,product_name_en,brands,labels_tags,categories_tags,countries_tags,origins,ingredients_text",
    tagtype_0: "categories",
    tag_contains_0: "contains",
    tag_0: "coffees",
  });

  let res: Response | null = null;
  let lastStatus = 0;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    res = await fetch(
      `https://world.openfoodfacts.org/cgi/search.pl?${params}`,
      { signal, headers: { Accept: "application/json" } },
    );
    lastStatus = res.status;
    if (res.ok) break;
    if (res.status !== 503 && res.status !== 429) break;
    await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
  }
  if (!res || !res.ok) {
    throw new Error(`Open Food Facts ${lastStatus || "error"}`);
  }
  const data = (await res.json()) as { products?: OffProduct[] };
  const mapped = (data.products ?? [])
    .map(offToCatalog)
    .filter((c): c is CatalogCoffee => Boolean(c));

  if (caffeine === "decaf") return mapped.filter((c) => c.caffeine === "decaf");
  if (caffeine === "caf") return mapped.filter((c) => c.caffeine !== "decaf");
  return mapped;
}
