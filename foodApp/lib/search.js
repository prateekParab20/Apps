/**
 * Filters + helpers for recipe records.
 */
window.CookbookSearch = {
  sections(recipes) {
    const counts = new Map();
    for (const r of recipes) {
      counts.set(r.section, (counts.get(r.section) || 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count }));
  },

  filter(recipes, { bookId = "all", section = "all", diet = "all", query = "" } = {}) {
    const q = query.trim().toLowerCase();
    return recipes.filter((r) => {
      if (bookId !== "all" && r.bookId !== bookId) return false;
      if (section !== "all" && r.section !== section) return false;
      if (diet === "vegetarian" && !r.isVegetarian) return false;
      if (diet === "adaptable" && !(r.isVegetarian || (r.substitutions && r.substitutions.length))) {
        return false;
      }
      if (!q) return true;
      const hay = [
        r.title,
        r.section,
        r.description || "",
        ...(r.ingredients || []),
        ...(r.tags || []),
        ...((r.substitutions || []).flatMap((s) => [s.from, s.to])),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  },

  byId(recipes, id) {
    return recipes.find((r) => r.id === id) || null;
  },

  /** Group ingredients into expandable sections by trailing ":" headers. */
  groupIngredients(list = []) {
    const groups = [];
    let current = { title: "Ingredients", items: [] };
    for (const line of list) {
      const trimmed = String(line).trim();
      if (!trimmed) continue;
      if (trimmed.endsWith(":") && trimmed.length < 48) {
        if (current.items.length || groups.length === 0) {
          if (current.items.length) groups.push(current);
        } else if (!current.items.length && groups.length) {
          // replace empty placeholder
        }
        current = { title: trimmed.replace(/:$/, ""), items: [] };
        continue;
      }
      current.items.push(trimmed);
    }
    if (current.items.length || !groups.length) groups.push(current);
    return groups.filter((g) => g.items.length);
  },

  applySubstitutions(ingredients = [], substitutions = []) {
    if (!substitutions.length) return ingredients.slice();
    // Longer "from" phrases first so "chicken breast" wins over "chicken"
    const ordered = [...substitutions].sort((a, b) => b.from.length - a.from.length);
    return ingredients.map((line) => {
      const trimmed = String(line).trim();
      // Keep section headers intact ("Crispy Chicken:")
      if (trimmed.endsWith(":") && trimmed.length < 48) return line;
      let out = line;
      for (const { from, to } of ordered) {
        const re = new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "ig");
        if (re.test(out)) {
          out = out.replace(re, to);
          break;
        }
      }
      return out;
    });
  },
};
