/**
 * Interactive cookbook — hash routes + cook/ingredient UI state.
 * Routes: #/  #/browse/:bookId  #/recipe/:id
 */
(() => {
  const books = window.COOKBOOK_BOOKS || [];
  const recipes = window.COOKBOOK_RECIPES || [];
  const Search = window.CookbookSearch;
  const Render = window.CookbookRender;

  const topbar = document.getElementById("topbar");
  const main = document.getElementById("main");

  const state = {
    bookId: "all",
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

  function bookTitle(id) {
    if (id === "all") return "All recipes";
    return books.find((b) => b.id === id)?.title || id;
  }

  function parseHash() {
    const raw = (location.hash || "#/").replace(/^#/, "") || "/";
    const parts = raw.split("/").filter(Boolean);
    if (parts[0] === "recipe" && parts[1]) {
      return { view: "recipe", id: decodeURIComponent(parts[1]) };
    }
    if (parts[0] === "browse") {
      return { view: "browse", bookId: parts[1] || "all" };
    }
    return { view: "home" };
  }

  function go(hash) {
    location.hash = hash;
  }

  function render() {
    const route = parseHash();

    if (route.view === "home") {
      const vegCount = recipes.filter((r) => r.isVegetarian).length;
      topbar.innerHTML = Render.topbar({ meta: `${recipes.length} recipes` });
      main.innerHTML = Render.home(books, recipes.length, vegCount);
      return;
    }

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

    state.bookId = route.bookId || "all";
    const pool =
      state.bookId === "all"
        ? recipes
        : recipes.filter((r) => r.bookId === state.bookId);
    const sections = Search.sections(pool);
    if (state.section !== "all" && !sections.some((s) => s.name === state.section)) {
      state.section = "all";
    }
    const filtered = Search.filter(pool, {
      bookId: "all",
      section: state.section,
      diet: state.diet,
      query: state.query,
    });

    topbar.innerHTML = Render.topbar({
      title: bookTitle(state.bookId),
      showBack: true,
      meta: `${filtered.length}`,
    });
    main.innerHTML = Render.browse({
      recipes: filtered,
      sections,
      bookId: state.bookId,
      section: state.section,
      diet: state.diet,
      query: state.query,
      bookTitle: bookTitle(state.bookId),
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
      if (parseHash().view === "recipe") {
        state.stepIndex = 0;
        state.openGroups = null;
        go(`#/browse/${state.bookId || "all"}`);
      } else {
        go("#/");
      }
      return;
    }

    if (action === "open-book") {
      state.section = "all";
      state.query = "";
      state.bookId = el.dataset.book || "all";
      state.diet = el.dataset.diet || "all";
      go(`#/browse/${state.bookId}`);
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
      // Blur any focused field before re-render so the OS keyboard dismisses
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
    }
    render();
  });

  render();
})();
