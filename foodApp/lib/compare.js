/**
 * Scale macros and compare assumed (generic) vs actual (scanned) for a quantity.
 */
window.CookbookCompare = (() => {
  function parseQuantityGrams(ingredientLine) {
    const s = String(ingredientLine || "");
    const kg = s.match(/(\d+(?:\.\d+)?)\s*kg\b/i);
    if (kg) return Number(kg[1]) * 1000;
    const g = s.match(/(\d+(?:\.\d+)?)\s*g\b/i);
    if (g) return Number(g[1]);
    const oz = s.match(/(\d+(?:\.\d+)?)\s*(?:oz|ounces?)\b/i);
    if (oz) return Number(oz[1]) * 28.3495;
    const lb = s.match(/(\d+(?:\.\d+)?)\s*(?:lb|lbs|pounds?)\b/i);
    if (lb) return Number(lb[1]) * 453.592;
    return null;
  }

  function cleanIngredientName(line) {
    return String(line || "")
      .replace(/^\d+[.)]\s*/, "")
      .replace(/\([^)]*\)/g, " ")
      .replace(/\d+(?:\.\d+)?\s*(?:kg|g|oz|ounces?|lb|lbs|ml|l|tsp|tbsp|cups?)\b/gi, " ")
      .replace(/[,:].*$/, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function scalePer100(macrosPer100g, grams) {
    if (!macrosPer100g || !grams || grams <= 0) return null;
    const f = grams / 100;
    const scale = (v) => (v == null ? null : Math.round(v * f * 10) / 10);
    return {
      calories: scale(macrosPer100g.calories),
      protein: scale(macrosPer100g.protein),
      carbs: scale(macrosPer100g.carbs),
      fat: scale(macrosPer100g.fat),
      grams,
    };
  }

  function delta(assumed, actual) {
    if (!assumed || !actual) return null;
    const d = (a, b) => (a == null || b == null ? null : Math.round((b - a) * 10) / 10);
    return {
      calories: d(assumed.calories, actual.calories),
      protein: d(assumed.protein, actual.protein),
      carbs: d(assumed.carbs, actual.carbs),
      fat: d(assumed.fat, actual.fat),
    };
  }

  function formatDelta(n, unit = "") {
    if (n == null) return "—";
    const sign = n > 0 ? "+" : "";
    return `${sign}${n}${unit}`;
  }

  return { parseQuantityGrams, cleanIngredientName, scalePer100, delta, formatDelta };
})();
