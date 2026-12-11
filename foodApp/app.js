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
  const VIEWPORT_META_BASE = "width=device-width, initial-scale=1, viewport-fit=cover";
  let viewportMeta = document.querySelector('meta[name="viewport"]');
  let lastNudgedWidth = 0;
  let nudgeTimer = 0;

  function readViewport() {
    const root = document.documentElement;
    const vv = window.visualViewport;
    const layoutWidth = Math.max(
      1,
      Math.floor(window.innerWidth || root.clientWidth || 0)
    );
    const layoutHeight = Math.max(
      1,
      Math.floor(window.innerHeight || root.clientHeight || 0)
    );

    let width = layoutWidth;
    let height = layoutHeight;
    let offsetLeft = 0;
    let scale = 1;

    if (vv) {
      scale = vv.scale || 1;
      offsetLeft = vv.offsetLeft || 0;
      if (Math.abs(scale - 1) < 0.02) {
        // Unzoomed: visualViewport is the live CSS size even when the
        // layout viewport (innerWidth) is stuck on the pre-rotate size.
        width = Math.max(1, Math.floor(vv.width || layoutWidth));
        height = Math.max(1, Math.floor(vv.height || layoutHeight));
      } else {
        // Pinch-zoom: layout CSS px ≈ visual * scale
        width = Math.max(1, Math.floor((vv.width || 0) * scale) || layoutWidth);
        height = Math.max(1, Math.floor((vv.height || 0) * scale) || layoutHeight);
      }
    }

    return { width, height, layoutWidth, layoutHeight, offsetLeft, scale };
  }

  /**
   * Nudge WebKit/Blink to rebuild the layout viewport when it lags the
   * visual viewport after orientation change (iPad Chrome classic).
   */
  function nudgeLayoutViewport(width) {
    if (!viewportMeta) {
      viewportMeta = document.querySelector('meta[name="viewport"]');
    }
    if (!viewportMeta || !width || width === lastNudgedWidth) return;
    lastNudgedWidth = width;
    // Explicit width forces a layout-viewport rebuild; restore device-width after.
    viewportMeta.setAttribute(
      "content",
      `width=${width}, initial-scale=1, viewport-fit=cover`
    );
    void document.documentElement.offsetWidth;
    viewportMeta.setAttribute("content", VIEWPORT_META_BASE);
    void document.documentElement.offsetWidth;
  }

  /**
   * Re-evaluate the full layout contract from the live visual viewport.
   * Always sync html/body box to that live width so .app’s containing block
   * cannot stay stuck at the pre-rotate layout size (which produced the
   * spurious margin-left:128px / margin-right:-256px evidence diffs).
   * Does not rebuild the DOM (avoids flicker).
   */
  function applyLayoutContract(options = {}) {
    const root = document.documentElement;
    const body = document.body;
    const scrollY = window.scrollY || 0;
    const vp = readViewport();
    const { width, height, layoutWidth, offsetLeft } = vp;
    const shell = Math.min(width, APP_MAX);
    const stuck = Math.abs(layoutWidth - width) > 1;

    root.style.setProperty("--vvw", `${width}px`);
    root.style.setProperty("--vvh", `${height}px`);
    root.style.setProperty("--shell-width", `${shell}px`);

    // Sync document box to the live visual width on every pass. Updating
    // (not one-shot locking) keeps the containing block matched after rotate.
    root.style.width = `${width}px`;
    root.style.maxWidth = `${width}px`;
    root.style.minWidth = `${width}px`;
    body.style.width = `${width}px`;
    body.style.maxWidth = `${width}px`;
    body.style.minWidth = `${width}px`;

    if (stuck || options.forceNudge) {
      nudgeLayoutViewport(width);
    }

    // Kill horizontal pan into a stale layout gutter
    const x = Math.max(0, Math.floor(offsetLeft || 0));
    root.scrollLeft = x;
    body.scrollLeft = x;
    window.scrollTo(x, scrollY);

    void document.getElementById("app")?.offsetWidth;
    return { width, height, shell, layoutWidth, stuck, offsetLeft };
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
    lastNudgedWidth = 0; // allow a fresh meta nudge for this rotation
    if (orientRaf) cancelAnimationFrame(orientRaf);
    clearTimeout(orientTimer);
    clearTimeout(nudgeTimer);

    let frames = 0;
    const settle = () => {
      applyLayoutContract({ forceNudge: true });
      root.classList.remove("is-rotating");
      orientRaf = 0;
      // Late chrome UI sometimes updates after the first settle
      clearTimeout(nudgeTimer);
      nudgeTimer = setTimeout(() => applyLayoutContract({ forceNudge: true }), 250);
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

  function render({ preserveScroll = false } = {}) {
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
      // Scroll to top only when entering a recipe — not on step next/prev.
      if (!preserveScroll) {
        window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
      }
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
      render({ preserveScroll: true });
      return;
    }

    if (action === "step-next") {
      const recipe = Search.byId(recipes, parseHash().id);
      const max = Math.max((recipe?.steps || []).length - 1, 0);
      state.stepIndex = Math.min(max, state.stepIndex + 1);
      syncOpenGroupsFromDom();
      render({ preserveScroll: true });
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
    window.visualViewport.addEventListener("scroll", scheduleLayoutReflow);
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

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
})();
