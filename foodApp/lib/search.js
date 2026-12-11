/**
 * Pure filters over recipe records.
 * Extend here for tags, veg-only, macros, etc.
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

  filter(recipes, { bookId = "all", section = "all", query = "" } = {}) {
    const q = query.trim().toLowerCase();
    return recipes.filter((r) => {
      if (bookId !== "all" && r.bookId !== bookId) return false;
      if (section !== "all" && r.section !== section) return false;
      if (!q) return true;
      const hay = [
        r.title,
        r.section,
        r.description || "",
        ...(r.ingredients || []),
        ...(r.tags || []),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  },

  byId(recipes, id) {
    return recipes.find((r) => r.id === id) || null;
  },
};
