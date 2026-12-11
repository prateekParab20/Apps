/**
 * Open Food Facts lookups (free, no API key).
 * User-Agent required; soft rate-limit ~15 req/min.
 */
window.CookbookNutrition = (() => {
  const UA = "CookbookApp/1.0 (sample; github.com/prateekParab20/Apps)";
  const BASE = "https://world.openfoodfacts.org";
  let timestamps = [];

  function waitForSlot() {
    const now = Date.now();
    timestamps = timestamps.filter((t) => now - t < 60_000);
    if (timestamps.length < 14) {
      timestamps.push(now);
      return Promise.resolve();
    }
    const wait = 60_000 - (now - timestamps[0]) + 50;
    return new Promise((r) => setTimeout(r, wait)).then(waitForSlot);
  }

  async function fetchJson(url) {
    await waitForSlot();
    const res = await fetch(url, { headers: { Accept: "application/json", "User-Agent": UA } });
    if (!res.ok) throw new Error(`OFF HTTP ${res.status}`);
    return res.json();
  }

  function pickNum(...vals) {
    for (const v of vals) {
      const n = Number(v);
      if (Number.isFinite(n)) return Math.round(n * 10) / 10;
    }
    return null;
  }

  function normalizeProduct(product, barcode) {
    if (!product) return null;
    const n = product.nutriments || {};
    const per100 = {
      calories: pickNum(n["energy-kcal_100g"], n.energy_kcal_100g, n["energy-kcal"], n.energy_kcal),
      protein: pickNum(n.proteins_100g, n.proteins),
      carbs: pickNum(n.carbohydrates_100g, n.carbohydrates),
      fat: pickNum(n.fat_100g, n.fat),
    };
    const servingSize = product.serving_size || null;
    return {
      id: barcode || product.code || product._id,
      barcode: String(barcode || product.code || ""),
      name: product.product_name || product.generic_name || "Unknown product",
      brand: (product.brands || "").split(",")[0].trim() || null,
      image: product.image_front_small_url || product.image_url || null,
      servingSize,
      macrosPer100g: per100,
      source: "openfoodfacts",
      url: product.url || (barcode ? `${BASE}/product/${barcode}` : null),
    };
  }

  async function byBarcode(barcode) {
    const code = String(barcode || "").replace(/\D/g, "");
    if (!code) throw new Error("Empty barcode");
    const data = await fetchJson(`${BASE}/api/v2/product/${encodeURIComponent(code)}.json`);
    if (data.status !== 1 || !data.product) {
      return { found: false, barcode: code, product: null };
    }
    return { found: true, barcode: code, product: normalizeProduct(data.product, code) };
  }

  async function searchByName(query, { pageSize = 5 } = {}) {
    const q = String(query || "").trim();
    if (!q) return [];
    const url =
      `${BASE}/cgi/search.pl?search_terms=${encodeURIComponent(q)}` +
      `&search_simple=1&action=process&json=1&page_size=${pageSize}`;
    const data = await fetchJson(url);
    const products = data.products || [];
    return products.map((p) => normalizeProduct(p, p.code)).filter(Boolean);
  }

  /** Generic baseline for a recipe ingredient name (first OFF search hit). */
  async function assumedForIngredientName(name) {
    const hits = await searchByName(name, { pageSize: 3 });
    return hits[0] || null;
  }

  return { byBarcode, searchByName, assumedForIngredientName, normalizeProduct };
})();
