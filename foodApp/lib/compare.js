/**
 * Scale macros, clean ingredient names, and match pantry products to recipe lines.
 */
window.CookbookCompare = (() => {
  const STOP = new Set([
    "a",
    "an",
    "the",
    "and",
    "or",
    "of",
    "to",
    "for",
    "with",
    "into",
    "in",
    "on",
    "raw",
    "fresh",
    "extra",
    "light",
    "fat",
    "free",
    "low",
    "high",
    "any",
    "cut",
    "strips",
    "pieces",
    "optional",
    "as",
    "needed",
    "cup",
    "cups",
    "tbsp",
    "tsp",
    "large",
    "small",
    "medium",
  ]);

  const CATEGORIES = {
    dairy: [
      "milk",
      "skimmed",
      "skim",
      "wholemilk",
      "almondmilk",
      "oatmilk",
      "soymilk",
      "cream",
      "creamer",
      "creme",
      "cheese",
      "cheddar",
      "mozzarella",
      "parmesan",
      "feta",
      "yogurt",
      "yoghurt",
      "butter",
      "whey",
      "cottage",
      "ricotta",
      "mascarpone",
      "ghee",
      "lactose",
    ],
    meat: [
      "chicken",
      "beef",
      "turkey",
      "lamb",
      "pork",
      "veal",
      "duck",
      "bacon",
      "ham",
      "sausage",
      "mince",
      "minced",
      "thigh",
      "breast",
      "steak",
      "wing",
      "drumstick",
      "ribs",
      "meatball",
    ],
    seafood: [
      "fish",
      "salmon",
      "tuna",
      "cod",
      "shrimp",
      "prawn",
      "crab",
      "lobster",
      "seafood",
      "anchovy",
      "sardine",
    ],
    egg: ["egg", "eggs", "eggwhite", "yolk"],
    produce: [
      "lettuce",
      "tomato",
      "onion",
      "garlic",
      "pepper",
      "spinach",
      "cucumber",
      "avocado",
      "lemon",
      "lime",
      "herb",
      "parsley",
      "cilantro",
      "basil",
      "potato",
      "carrot",
      "broccoli",
      "mushroom",
      "apple",
      "banana",
      "berry",
    ],
    grain: [
      "rice",
      "pasta",
      "noodle",
      "bread",
      "tortilla",
      "wrap",
      "flour",
      "oat",
      "oats",
      "quinoa",
      "couscous",
      "bagel",
      "bun",
    ],
    oil: ["oil", "olive", "vegetableoil", "sesameoil", "spray"],
    sweet: ["sugar", "honey", "syrup", "chocolate", "cocoa", "nutella", "jam", "maple"],
  };

  const SYNONYMS = {
    yoghurt: "yogurt",
    fillets: "fillet",
    breasts: "breast",
    thighs: "thigh",
    tomatoes: "tomato",
    onions: "onion",
    peppers: "pepper",
    cloves: "garlic",
    mince: "minced",
    wrap: "tortilla",
    wraps: "tortilla",
  };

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
    const ml = s.match(/(\d+(?:\.\d+)?)\s*ml\b/i);
    if (ml) return Number(ml[1]); // treat ml ≈ g for macros scaling heuristic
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

  function normalizeToken(t) {
    let s = String(t || "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    if (SYNONYMS[s]) s = SYNONYMS[s];
    if (s.endsWith("oes") && s.length > 4) s = s.slice(0, -2); // tomatoes → tomat
    else if (s.endsWith("ies") && s.length > 4) s = s.slice(0, -3) + "y";
    else if (s.endsWith("s") && s.length > 3 && !s.endsWith("ss")) s = s.slice(0, -1);
    return s;
  }

  function tokensFrom(text) {
    return String(text || "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .map(normalizeToken)
      .filter((t) => t && t.length > 1 && !STOP.has(t));
  }

  function categoriesForTokens(tokenSet) {
    const hit = new Set();
    for (const [cat, words] of Object.entries(CATEGORIES)) {
      for (const w of words) {
        const nw = normalizeToken(w);
        if (tokenSet.has(nw) || [...tokenSet].some((t) => t.includes(nw) || nw.includes(t))) {
          hit.add(cat);
          break;
        }
      }
    }
    return hit;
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

  /**
   * Rank pantry products for a recipe ingredient line.
   * Hard-excludes cross-category mismatches (e.g. milk vs chicken breast).
   */
  function rankPantryForLine(ingredientLine, pantryItems = []) {
    const cleaned = cleanIngredientName(ingredientLine);
    const lineTokens = tokensFrom(cleaned);
    const lineSet = new Set(lineTokens);
    const lineCats = categoriesForTokens(lineSet);

    const scored = [];
    for (const item of pantryItems || []) {
      const hay = `${item.name || ""} ${item.brand || ""}`;
      const prodTokens = tokensFrom(hay);
      const prodSet = new Set(prodTokens);
      const prodCats = categoriesForTokens(prodSet);

      // Category gate: if the line is clearly meat and not dairy, drop dairy products.
      let excluded = false;
      let excludeReason = "";
      const exclusivePairs = [
        ["meat", "dairy"],
        ["seafood", "dairy"],
        ["meat", "seafood"],
        ["dairy", "meat"],
        ["dairy", "seafood"],
        ["egg", "dairy"],
      ];
      for (const [need, ban] of exclusivePairs) {
        if (lineCats.has(need) && !lineCats.has(ban) && prodCats.has(ban) && !prodCats.has(need)) {
          excluded = true;
          excludeReason = `${ban} product for ${need} line`;
          break;
        }
      }
      // Extra: bare "milk" products never match non-dairy lines
      if (!excluded && prodSet.has("milk") && !lineSet.has("milk") && !lineCats.has("dairy")) {
        excluded = true;
        excludeReason = "milk product for non-dairy line";
      }

      if (excluded) {
        scored.push({ item, score: -1, excluded: true, reason: excludeReason, overlap: [] });
        continue;
      }

      const overlap = [...lineSet].filter(
        (t) => prodSet.has(t) || [...prodSet].some((p) => p.startsWith(t) || t.startsWith(p))
      );
      let score = overlap.length * 3;

      // Partial brand/name contains cleaned phrase
      const hayLower = hay.toLowerCase();
      if (cleaned && hayLower.includes(cleaned.toLowerCase())) score += 8;
      for (const t of lineTokens) {
        if (t.length >= 4 && hayLower.includes(t)) score += 1;
      }

      // Prefer at least one real overlap for "smart" list
      if (overlap.length === 0 && score < 3) {
        scored.push({ item, score: 0, excluded: false, reason: "weak match", overlap: [] });
        continue;
      }

      scored.push({ item, score, excluded: false, reason: "", overlap });
    }

    scored.sort((a, b) => b.score - a.score);
    const matches = scored.filter((s) => !s.excluded && s.score > 0);
    const weak = scored.filter((s) => !s.excluded && s.score === 0);
    return {
      cleaned,
      lineCategories: [...lineCats],
      matches,
      weak,
      excluded: scored.filter((s) => s.excluded),
    };
  }

  /** Flat non-header ingredient lines in recipe order (same order as detail UI). */
  function flatIngredientLines(ingredients = []) {
    const out = [];
    for (const line of ingredients || []) {
      const trimmed = String(line).trim();
      if (!trimmed) continue;
      if (trimmed.endsWith(":") && trimmed.length < 48) continue;
      out.push(trimmed);
    }
    return out;
  }

  return {
    parseQuantityGrams,
    cleanIngredientName,
    scalePer100,
    delta,
    formatDelta,
    rankPantryForLine,
    flatIngredientLines,
    tokensFrom,
  };
})();
