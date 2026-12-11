/**
 * Cookbook browser — hash routing + view state.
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
    query: "",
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
      topbar.innerHTML = Render.topbar({
        meta: `${recipes.length} recipes`,
      });
      main.innerHTML = Render.home(books, recipes.length);
      return;
    }

    if (route.view === "recipe") {
      const recipe = Search.byId(recipes, route.id);
      if (!recipe) {
        go("#/");
        return;
      }
      topbar.innerHTML = Render.topbar({
        title: "Recipe",
        showBack: true,
        meta: Render.bookLabel[recipe.bookId] || "",
      });
      main.innerHTML = Render.detail(recipe);
      window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
      return;
    }

    // browse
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
      bookId: "all", // already pooled
      section: state.section,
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
      query: state.query,
      bookTitle: bookTitle(state.bookId),
    });

    const input = main.querySelector(".search");
    if (input) {
      input.focus({ preventScroll: true });
      const val = input.value;
      input.setSelectionRange(val.length, val.length);
    }
  }

  document.addEventListener("click", (e) => {
    // Preserve PDF social links — don't treat them as card navigation
    if (e.target.closest("a.social-link")) return;

    const el = e.target.closest("[data-action]");
    if (!el) return;
    const action = el.dataset.action;

    if (action === "back") {
      if (parseHash().view === "recipe") {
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
      go(`#/browse/${state.bookId}`);
      return;
    }

    if (action === "set-section") {
      state.section = el.dataset.section || "all";
      render();
      return;
    }

    if (action === "open-recipe") {
      go(`#/recipe/${encodeURIComponent(el.dataset.id)}`);
    }
  });

  document.addEventListener("input", (e) => {
    if (e.target.matches("[data-action='search']")) {
      state.query = e.target.value;
      render();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    if (e.target.closest("a.social-link")) return;
    const card = e.target.closest(".recipe-card[data-action='open-recipe']");
    if (!card) return;
    e.preventDefault();
    go(`#/recipe/${encodeURIComponent(card.dataset.id)}`);
  });

  window.addEventListener("hashchange", render);
  render();
})();
