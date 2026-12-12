/**
 * Interactive cookbook — hash routes + cook/ingredient UI state.
 * Routes: #/  (recipes)  #/recipe/:id  #/ingredients (My Ingredients scan)
 */
(() => {
  const recipes = window.COOKBOOK_RECIPES || [];
  const Search = window.CookbookSearch;
  const Render = window.CookbookRender;
  const Pantry = window.CookbookPantry;
  const Nutrition = window.CookbookNutrition;
  const Compare = window.CookbookCompare;
  const Scan = window.CookbookScan;

  const topbar = document.getElementById("topbar");
  const main = document.getElementById("main");
  const drawerRoot = document.getElementById("drawer-root");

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
    drawerOpen: false,
    scanStatus: "",
    draft: null,
    scanning: false,
    /** @type {Record<string, Record<number, { productId: string, productName: string, resultHtml: string }>>} */
    lineMatchesByRecipe: {},
    pantryPick: null, // { recipeId, lineIndex, lineText }
  };

  function parseHash() {
    const raw = (location.hash || "#/").replace(/^#/, "") || "/";
    const parts = raw.split("/").filter(Boolean);
    if (parts[0] === "recipe" && parts[1]) {
      return { view: "recipe", id: decodeURIComponent(parts[1]) };
    }
    if (parts[0] === "ingredients") {
      return { view: "ingredients" };
    }
    // #/, #/browse, #/browse/:anything → single all-recipes browse
    return { view: "browse" };
  }

  function setDrawer(open) {
    state.drawerOpen = !!open;
    const route = parseHash();
    const active = route.view === "ingredients" ? "ingredients" : "recipes";
    drawerRoot.innerHTML = Render.drawer({ active });
    const drawer = document.getElementById("app-drawer");
    const backdrop = drawerRoot.querySelector(".drawer-backdrop");
    if (!drawer || !backdrop) return;
    drawer.hidden = !state.drawerOpen;
    backdrop.hidden = !state.drawerOpen;
    drawer.setAttribute("aria-hidden", state.drawerOpen ? "false" : "true");
  }

  function setStatus(msg) {
    state.scanStatus = msg || "";
    const el = document.getElementById("scan-status");
    if (el) el.textContent = state.scanStatus;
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
    setDrawer(state.drawerOpen);

    if (route.view === "ingredients") {
      Scan.stop().catch(() => {});
      state.scanning = false;
      topbar.innerHTML = Render.topbar({
        title: `My <span>Ingredients</span>`,
        showBack: false,
        meta: `${Pantry.load().length}`,
      });
      main.innerHTML = Render.ingredientsHome({
        items: Pantry.load(),
        status: state.scanStatus,
        draft: state.draft,
        recipes,
      });
      wireIngredientsUi();
      if (!preserveScroll) {
        window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
      }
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
      const pick =
        state.pantryPick && state.pantryPick.recipeId === recipe.id ? state.pantryPick : null;
      topbar.innerHTML = Render.topbar({
        title: "Recipe",
        showBack: true,
        meta: Render.bookLabel[recipe.bookId] || "",
      });
      main.innerHTML = Render.detail(recipe, {
        useSubs: state.useSubs,
        stepIndex: state.stepIndex,
        openGroups: state.openGroups,
        pantryItems: Pantry.load(),
        lineMatches: state.lineMatchesByRecipe[recipe.id] || {},
        pantryPick: pick,
      });
      // Scroll to top only when entering a recipe — not on step next/prev.
      if (!preserveScroll) {
        window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
      } else if (pick) {
        document.getElementById("pantry-pick-sheet")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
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

  async function lookupBarcode(code) {
    setStatus(`Looking up ${code} on Open Food Facts…`);
    try {
      const result = await Nutrition.byBarcode(code);
      if (!result.found) {
        state.draft = {
          id: code,
          barcode: code,
          name: `Unknown (${code})`,
          brand: null,
          macrosPer100g: { calories: null, protein: null, carbs: null, fat: null },
          source: "manual",
          needsConfirm: true,
        };
        setStatus(`Barcode ${code} not in Open Food Facts. Enter macros manually or try OCR.`);
        render({ preserveScroll: true });
        document.getElementById("manual-entry")?.removeAttribute("hidden");
        return;
      }
      state.draft = { ...result.product, needsConfirm: false };
      setStatus(`Found: ${result.product.name}`);
      render({ preserveScroll: true });
    } catch (err) {
      setStatus(`Lookup failed: ${err.message || err}`);
    }
  }

  function wireIngredientsUi() {
    const barcodeFile = document.getElementById("barcode-file");
    barcodeFile?.addEventListener("change", async () => {
      const file = barcodeFile.files?.[0];
      if (!file) return;
      setStatus("Reading barcode from image…");
      try {
        const code = await Scan.scanFile(file);
        if (!code) {
          setStatus("No barcode found in that image.");
          return;
        }
        await lookupBarcode(code);
      } catch (err) {
        setStatus(`Image scan failed: ${err.message || err}`);
      }
    });

    const cameraSelect = document.getElementById("camera-select");
    cameraSelect?.addEventListener("change", () => {
      switchCameraFromSelect();
    });
  }

  function onBarcodeScanned(code) {
    const panel = document.getElementById("scanner-panel");
    setStatus(`Scanned ${code}`);
    Scan.stop()
      .catch(() => {})
      .then(() => {
        state.scanning = false;
        if (panel) panel.hidden = true;
        return lookupBarcode(code);
      });
  }

  async function fillCameraSelect(preferRearLabel = true, { permitGetUserMedia = false } = {}) {
    const sel = document.getElementById("camera-select");
    if (!sel) return [];
    try {
      // While preview is live, never open a second getUserMedia — it stops the feed.
      const cams = await Scan.listCameras({
        permitGetUserMedia: permitGetUserMedia && !state.scanning && !Scan.isScanning?.(),
      });
      const prev = sel.value;
      sel.innerHTML =
        `<option value="">Select camera…</option>` +
        cams
          .map((c) => {
            const rear = c.rear || /back|rear|environment|world/i.test(c.label);
            const tag = rear ? " (rear)" : /front|user|face|selfie/i.test(c.label) ? " (front)" : "";
            return `<option value="${String(c.id).replace(/"/g, "")}">${String(c.label).replace(/</g, "&lt;")}${tag}</option>`;
          })
          .join("");
      if (prev && [...sel.options].some((o) => o.value === prev)) {
        sel.value = prev;
      } else if (preferRearLabel) {
        const rearOpt = [...sel.options].find((o) => /\(rear\)/i.test(o.textContent || ""));
        if (rearOpt) sel.value = rearOpt.value;
      }
      return cams;
    } catch (err) {
      sel.innerHTML = `<option value="">No cameras found</option>`;
      setStatus(`Camera list failed: ${err.message || err}`);
      return [];
    }
  }

  async function openScanner() {
    const panel = document.getElementById("scanner-panel");
    const errBox = document.getElementById("camera-error");
    if (!panel) return;
    panel.hidden = false;
    if (errBox) {
      errBox.hidden = true;
      errBox.textContent = "";
    }
    Scan.clearCachedCameraIds?.();
    setStatus("Starting rear camera…");
    // Build the picker BEFORE start (one permission nudge). After start, only
    // refresh labels without opening another stream.
    await fillCameraSelect(true, { permitGetUserMedia: true });
    try {
      const result = await Scan.startCamera("barcode-reader", onBarcodeScanned, (msg) => {
        setStatus(msg);
      });
      state.scanning = true;
      setStatus(`Rear camera ready (${result.info}). Point at a barcode…`);
      // Refresh list without getUserMedia so we don't kill the live rear feed.
      await fillCameraSelect(false, { permitGetUserMedia: false });
    } catch (err) {
      state.scanning = false;
      const detail = err.message || String(err);
      setStatus(`Rear camera failed. Use the Camera list (front works as a fallback).`);
      if (errBox) {
        errBox.hidden = false;
        errBox.textContent = `Rear camera error: ${detail}`;
      }
      await fillCameraSelect(true, { permitGetUserMedia: true });
    }
  }

  async function switchCameraFromSelect() {
    const sel = document.getElementById("camera-select");
    const errBox = document.getElementById("camera-error");
    const deviceId = sel?.value;
    if (!deviceId) return;
    const label = sel.options[sel.selectedIndex]?.textContent || "";
    const panel = document.getElementById("scanner-panel");
    if (panel) panel.hidden = false;
    if (errBox) {
      errBox.hidden = true;
      errBox.textContent = "";
    }
    setStatus(`Switching to ${label}…`);
    try {
      const info = await Scan.startCameraById("barcode-reader", deviceId, onBarcodeScanned, label);
      state.scanning = true;
      setStatus(`Camera ready (${info}). Point at a barcode…`);
    } catch (err) {
      state.scanning = false;
      const detail = err.message || String(err);
      setStatus(`Camera switch failed.`);
      if (errBox) {
        errBox.hidden = false;
        errBox.textContent = `Camera error: ${detail}`;
      }
    }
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

    if (action === "open-drawer") {
      setDrawer(true);
      return;
    }
    if (action === "close-drawer") {
      setDrawer(false);
      return;
    }
    if (action === "nav") {
      setDrawer(false);
      go(el.dataset.hash || "#/");
      return;
    }

    if (action === "open-scanner") {
      openScanner();
      return;
    }
    if (action === "close-scanner") {
      Scan.stop().catch(() => {});
      state.scanning = false;
      const panel = document.getElementById("scanner-panel");
      if (panel) panel.hidden = true;
      setStatus("");
      return;
    }
    if (action === "toggle-manual-entry") {
      const panel = document.getElementById("manual-entry");
      if (panel) panel.hidden = !panel.hidden;
      return;
    }
    if (action === "toggle-ocr") {
      const panel = document.getElementById("ocr-entry");
      if (panel) panel.hidden = !panel.hidden;
      return;
    }
    if (action === "fill-sample-barcode") {
      const input = document.getElementById("manual-barcode");
      if (input) input.value = "3017620422003";
      return;
    }
    if (action === "lookup-barcode") {
      const code = document.getElementById("manual-barcode")?.value?.trim();
      if (!code) {
        setStatus("Enter a barcode number first.");
        return;
      }
      lookupBarcode(code);
      return;
    }
    if (action === "run-ocr") {
      const file = document.getElementById("ocr-file")?.files?.[0];
      if (!file) {
        setStatus("Choose a nutrition label photo first.");
        return;
      }
      setStatus("Running Tesseract OCR…");
      Scan.ocrLabelImage(file)
        .then((parsed) => {
          state.draft = {
            id: `ocr-${Date.now()}`,
            barcode: "",
            name: "OCR label",
            brand: null,
            macrosPer100g: {
              calories: parsed.calories,
              protein: parsed.protein,
              carbs: parsed.carbs,
              fat: parsed.fat,
            },
            source: "tesseract-ocr",
            needsConfirm: true,
          };
          setStatus("OCR finished — confirm macros before saving.");
          render({ preserveScroll: true });
          document.getElementById("ocr-entry")?.removeAttribute("hidden");
        })
        .catch((err) => setStatus(`OCR failed: ${err.message || err}`));
      return;
    }
    if (action === "save-draft") {
      if (!state.draft) return;
      // pull edits
      main.querySelectorAll("[data-draft-field]").forEach((input) => {
        const key = input.dataset.draftField;
        if (key === "name") state.draft.name = input.value.trim() || state.draft.name;
        else {
          const n = input.value === "" ? null : Number(input.value);
          state.draft.macrosPer100g = state.draft.macrosPer100g || {};
          state.draft.macrosPer100g[key] = Number.isFinite(n) ? n : null;
        }
      });
      Pantry.upsert({ ...state.draft, needsConfirm: false });
      state.draft = null;
      setStatus("Saved to My Ingredients (this device only).");
      render({ preserveScroll: true });
      return;
    }
    if (action === "dismiss-draft") {
      state.draft = null;
      setStatus("");
      render({ preserveScroll: true });
      return;
    }
    if (action === "remove-item") {
      Pantry.remove(el.dataset.id);
      render({ preserveScroll: true });
      return;
    }
    if (action === "clear-pantry") {
      if (confirm("Clear all saved ingredients on this device?")) {
        Pantry.clear();
        render({ preserveScroll: true });
      }
      return;
    }
    if (action === "compare-item") {
      // Saved product → browse recipes and match from inside a recipe.
      setStatus("Open a recipe, then tap My ingredient on a line.");
      setDrawer(false);
      go("#/");
      return;
    }

    if (action === "match-pantry") {
      const route = parseHash();
      if (route.view !== "recipe") return;
      syncOpenGroupsFromDom();
      const lineIndex = Number(el.dataset.lineIndex);
      const recipe = Search.byId(recipes, route.id);
      const lines = Compare.flatIngredientLines(
        state.useSubs && recipe?.substitutions?.length
          ? Search.applySubstitutions(recipe.ingredients || [], recipe.substitutions)
          : recipe?.ingredients || []
      );
      const lineText = lines[lineIndex] || el.dataset.line || "";
      state.pantryPick = { recipeId: route.id, lineIndex, lineText };
      render({ preserveScroll: true });
      return;
    }
    if (action === "cancel-pantry-pick") {
      state.pantryPick = null;
      syncOpenGroupsFromDom();
      render({ preserveScroll: true });
      return;
    }
    if (action === "clear-pantry-match") {
      const route = parseHash();
      const lineIndex = Number(el.dataset.lineIndex);
      const map = state.lineMatchesByRecipe[route.id];
      if (map) delete map[lineIndex];
      state.pantryPick = null;
      syncOpenGroupsFromDom();
      render({ preserveScroll: true });
      return;
    }
    if (action === "apply-pantry") {
      const route = parseHash();
      if (route.view !== "recipe") return;
      const lineIndex = Number(el.dataset.lineIndex);
      const productId = el.dataset.productId;
      const product = Pantry.get(productId);
      const recipe = Search.byId(recipes, route.id);
      const lines = Compare.flatIngredientLines(
        state.useSubs && recipe?.substitutions?.length
          ? Search.applySubstitutions(recipe.ingredients || [], recipe.substitutions)
          : recipe?.ingredients || []
      );
      const line = lines[lineIndex];
      if (!product || !recipe || !line) return;
      syncOpenGroupsFromDom();
      const name = Compare.cleanIngredientName(line);
      const grams = Compare.parseQuantityGrams(line) || 100;
      const finish = (assumedProduct, assumedNote) => {
        const assumedScaled = Compare.scalePer100(assumedProduct?.macrosPer100g || null, grams);
        const actualScaled = Compare.scalePer100(product.macrosPer100g, grams);
        const delta = Compare.delta(assumedScaled, actualScaled);
        const resultHtml = Render.compareResultHtml({
          ingredientLine: line,
          grams,
          assumedScaled,
          actualScaled,
          delta,
          assumedName: assumedProduct
            ? `${assumedProduct.name}${assumedProduct.brand ? ` (${assumedProduct.brand})` : ""}`
            : assumedNote || "No assumed match for ingredient name",
          actualName: `${product.name}${product.brand ? ` (${product.brand})` : ""}`,
        });
        if (!state.lineMatchesByRecipe[recipe.id]) state.lineMatchesByRecipe[recipe.id] = {};
        state.lineMatchesByRecipe[recipe.id][lineIndex] = {
          productId: product.id,
          productName: `${product.name}${product.brand ? ` (${product.brand})` : ""}`,
          resultHtml,
        };
        state.pantryPick = null;
        render({ preserveScroll: true });
      };
      // Always attach your product; assumed macros are best-effort (OFF can 503).
      Nutrition.assumedForIngredientName(name)
        .then((assumedProduct) => finish(assumedProduct))
        .catch(() => finish(null, "Assumed macros unavailable (lookup failed)"));
      return;
    }

    if (action === "back") {
      state.stepIndex = 0;
      state.openGroups = null;
      state.pantryPick = null;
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
      state.pantryPick = null;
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
    const route = parseHash();
    if (route.view !== "recipe") {
      state.stepIndex = 0;
      state.openGroups = null;
      ensureBrowseHash();
    }
    if (route.view !== "ingredients") {
      Scan.stop().catch(() => {});
      state.scanning = false;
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
