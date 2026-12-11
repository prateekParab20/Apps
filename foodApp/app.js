/**
 * Interactive cookbook — hash routes + cook/ingredient UI state.
 * Routes: #/  (all recipes)  #/recipe/:id
 */
(() => {
  const recipes = window.COOKBOOK_RECIPES || [];
  const Search = window.CookbookSearch;
  const Render = window.CookbookRender;

  const topbar = document.getElementById("topbar");
  const main = document.getElementById("main");

  const state = {
    section: "all",
    diet: "all",
    query: "",
    useSubs: false,
    stepIndex: 0,
    openGroups: null,
    // Only restore search focus after typing — never after diet/section chip taps
    // (that was opening the mobile keyboard on every filter click).
    keepSearchFocus: false,
  };

  function parseHash() {
    const raw = (location.hash || "#/").replace(/^#/, "") || "/";
    const parts = raw.split("/").filter(Boolean);
    if (parts[0] === "recipe" && parts[1]) {
      return { view: "recipe", id: decodeURIComponent(parts[1]) };
    }
    // #/, #/browse, #/browse/:anything → single all-recipes browse
    return { view: "browse" };
  }

  function go(hash) {
    location.hash = hash;
  }

  function ensureBrowseHash() {
    const raw = location.hash || "";
    if (!raw || raw === "#" || raw === "#/") return;
    if (raw.startsWith("#/browse")) {
      // Collapse legacy book browse URLs onto the single list
      history.replaceState(null, "", "#/");
    }
  }

  const APP_MAX = 1120;

  function readViewport() {
    const root = document.documentElement;
    const vv = window.visualViewport;
    return {
      width: Math.max(
        1,
        Math.floor((vv && vv.width) || window.innerWidth || root.clientWidth || 0)
      ),
      height: Math.max(
        1,
        Math.floor((vv && vv.height) || window.innerHeight || root.clientHeight || 0)
      ),
    };
  }

  /**
   * Re-evaluate the full layout contract from the live viewport.
   * --shell-width is px (not %), so .app cannot stick to the startup
   * orientation’s % containing block. Never set html/body width in px —
   * that locks the layout viewport on iPad Chrome after rotate.
   * Does not rebuild the DOM (avoids flicker).
   */
  function applyLayoutContract() {
    const root = document.documentElement;
    const scrollY = window.scrollY || 0;
    const { width, height } = readViewport();
    const shell = Math.min(width, APP_MAX);

    root.style.setProperty("--vvw", `${width}px`);
    root.style.setProperty("--vvh", `${height}px`);
    root.style.setProperty("--shell-width", `${shell}px`);

    // Clear any legacy inline locks from earlier builds
    root.style.removeProperty("width");
    root.style.removeProperty("max-width");
    document.body.style.removeProperty("width");
    document.body.style.removeProperty("max-width");

    root.scrollLeft = 0;
    document.body.scrollLeft = 0;
    window.scrollTo(0, scrollY);

    void document.getElementById("app")?.offsetWidth;
    return { width, height, shell };
  }

  let layoutRaf = 0;
  let orientRaf = 0;
  let orientTimer = 0;

  function scheduleLayoutReflow() {
    if (layoutRaf) cancelAnimationFrame(layoutRaf);
    layoutRaf = requestAnimationFrame(() => {
      layoutRaf = 0;
      applyLayoutContract();
    });
  }

  function onOrientationChange() {
    const root = document.documentElement;
    root.classList.add("is-rotating");
    const before = readViewport();
    if (orientRaf) cancelAnimationFrame(orientRaf);
    clearTimeout(orientTimer);

    let frames = 0;
    const settle = () => {
      applyLayoutContract();
      root.classList.remove("is-rotating");
      orientRaf = 0;
    };

    const tick = () => {
      const applied = applyLayoutContract();
      frames += 1;
      const changed =
        applied.width !== before.width || applied.height !== before.height;
      if (changed) {
        // Viewport flipped — one more frame for chrome UI to settle
        orientRaf = requestAnimationFrame(settle);
        return;
      }
      if (frames < 60) {
        orientRaf = requestAnimationFrame(tick);
        return;
      }
      settle();
    };
    orientRaf = requestAnimationFrame(tick);
    // Fallback if rAF is throttled in background tabs
    orientTimer = setTimeout(settle, 500);
  }

  function render() {
    const route = parseHash();

    if (route.view === "recipe") {
      const recipe = Search.byId(recipes, route.id);
      if (!recipe) {
        go("#/");
        return;
      }
      if (state.openGroups == null) {
        const groups = Search.groupIngredients(recipe.ingredients || []);
        state.openGroups = new Set(groups.map((_, i) => i));
      }
      topbar.innerHTML = Render.topbar({
        title: "Recipe",
        showBack: true,
        meta: Render.bookLabel[recipe.bookId] || "",
      });
      main.innerHTML = Render.detail(recipe, {
        useSubs: state.useSubs,
        stepIndex: state.stepIndex,
        openGroups: state.openGroups,
      });
      window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
      return;
    }

    const sections = Search.sections(recipes);
    if (state.section !== "all" && !sections.some((s) => s.name === state.section)) {
      state.section = "all";
    }
    const filtered = Search.filter(recipes, {
      bookId: "all",
      section: state.section,
      diet: state.diet,
      query: state.query,
    });

    topbar.innerHTML = Render.topbar({
      title: `Cook<span>book</span>`,
      showBack: false,
      meta: `${filtered.length}`,
    });
    main.innerHTML = Render.browse({
      recipes: filtered,
      sections,
      section: state.section,
      diet: state.diet,
      query: state.query,
    });

    const input = main.querySelector(".search");
    if (input && state.keepSearchFocus) {
      input.focus({ preventScroll: true });
      const val = input.value;
      input.setSelectionRange(val.length, val.length);
    }
    state.keepSearchFocus = false;
  }

  function syncOpenGroupsFromDom() {
    const set = new Set();
    main.querySelectorAll("details.ing-group").forEach((el) => {
      if (el.open) set.add(Number(el.dataset.group));
    });
    state.openGroups = set;
  }

  document.addEventListener("click", (e) => {
    if (e.target.closest("a.social-link")) return;

    const el = e.target.closest("[data-action]");
    if (!el) return;
    const action = el.dataset.action;

    if (action === "back") {
      state.stepIndex = 0;
      state.openGroups = null;
      go("#/");
      return;
    }

    if (action === "set-section") {
      state.section = el.dataset.section || "all";
      state.keepSearchFocus = false;
      if (document.activeElement && typeof document.activeElement.blur === "function") {
        document.activeElement.blur();
      }
      render();
      return;
    }

    if (action === "set-diet") {
      state.diet = el.dataset.diet || "all";
      state.keepSearchFocus = false;
      if (document.activeElement && typeof document.activeElement.blur === "function") {
        document.activeElement.blur();
      }
      render();
      return;
    }

    if (action === "open-recipe") {
      state.stepIndex = 0;
      state.openGroups = null;
      state.useSubs = state.diet === "vegetarian" || state.diet === "adaptable";
      go(`#/recipe/${encodeURIComponent(el.dataset.id)}`);
      return;
    }

    if (action === "toggle-subs") {
      state.useSubs = el.checked;
      syncOpenGroupsFromDom();
      render();
      return;
    }

    if (action === "expand-all") {
      const recipe = Search.byId(recipes, parseHash().id);
      const n = Search.groupIngredients(recipe?.ingredients || []).length;
      state.openGroups = new Set([...Array(n).keys()]);
      render();
      return;
    }

    if (action === "collapse-all") {
      state.openGroups = new Set();
      render();
      return;
    }

    if (action === "step-prev") {
      state.stepIndex = Math.max(0, state.stepIndex - 1);
      syncOpenGroupsFromDom();
      render();
      return;
    }

    if (action === "step-next") {
      const recipe = Search.byId(recipes, parseHash().id);
      const max = Math.max((recipe?.steps || []).length - 1, 0);
      state.stepIndex = Math.min(max, state.stepIndex + 1);
      syncOpenGroupsFromDom();
      render();
    }
  });

  document.addEventListener("toggle", (e) => {
    if (e.target.matches?.("details.ing-group")) {
      syncOpenGroupsFromDom();
    }
  }, true);

  document.addEventListener("input", (e) => {
    if (e.target.matches("[data-action='search']")) {
      state.query = e.target.value;
      state.keepSearchFocus = true;
      render();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    if (e.target.closest("a.social-link, input, textarea, summary, button")) return;
    const card = e.target.closest(".recipe-card[data-action='open-recipe']");
    if (!card) return;
    e.preventDefault();
    state.stepIndex = 0;
    state.openGroups = null;
    go(`#/recipe/${encodeURIComponent(card.dataset.id)}`);
  });

  window.addEventListener("hashchange", () => {
    if (parseHash().view !== "recipe") {
      state.stepIndex = 0;
      state.openGroups = null;
      ensureBrowseHash();
    }
    render();
    scheduleLayoutReflow();
  });

  window.addEventListener("resize", scheduleLayoutReflow);
  window.addEventListener("orientationchange", onOrientationChange);
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", scheduleLayoutReflow);
  }
  if (window.screen?.orientation?.addEventListener) {
    window.screen.orientation.addEventListener("change", onOrientationChange);
  }
  const orientationMq = window.matchMedia("(orientation: portrait)");
  if (orientationMq.addEventListener) {
    orientationMq.addEventListener("change", onOrientationChange);
  } else if (orientationMq.addListener) {
    orientationMq.addListener(onOrientationChange);
  }

  ensureBrowseHash();
  render();
  scheduleLayoutReflow();
})();
