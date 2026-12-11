/**
 * Personal My Ingredients collection — localStorage only.
 * Not inferred from Open Food Facts; only what the user saves.
 */
window.CookbookPantry = (() => {
  const KEY = "cookbook.myIngredients.v1";

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  function save(list) {
    localStorage.setItem(KEY, JSON.stringify(list));
    return list;
  }

  function upsert(item) {
    const list = load();
    const id = item.id || item.barcode || `manual-${Date.now()}`;
    const next = {
      ...item,
      id,
      savedAt: item.savedAt || new Date().toISOString(),
    };
    const idx = list.findIndex((x) => x.id === id || (item.barcode && x.barcode === item.barcode));
    if (idx >= 0) list[idx] = { ...list[idx], ...next };
    else list.unshift(next);
    return save(list);
  }

  function remove(id) {
    return save(load().filter((x) => x.id !== id));
  }

  function get(id) {
    return load().find((x) => x.id === id) || null;
  }

  function clear() {
    return save([]);
  }

  return { load, save, upsert, remove, get, clear };
})();
