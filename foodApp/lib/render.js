/**
 * Interactive UI renderers — cards, expandable panels, cook steps.
 * No PDF page screenshots in the layout.
 */
window.CookbookRender = (() => {
  const bookLabel = {
    jalal: "Jalal’s",
    mealprep: "Meal Prep",
  };

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function macrosLine(m) {
    if (!m || m.calories == null) return "";
    const parts = [`${m.calories} cal`];
    if (m.protein != null) parts.push(`${m.protein}g P`);
    if (m.carbs != null) parts.push(`${m.carbs}g C`);
    if (m.fat != null) parts.push(`${m.fat}g F`);
    return parts.join(" · ");
  }

  function socialLinks(links) {
    if (!links || !Object.keys(links).length) return "";
    const labels = { youtube: "YouTube", instagram: "Instagram", tiktok: "TikTok" };
    const order = ["youtube", "instagram", "tiktok"];
    const items = order
      .filter((k) => links[k])
      .map(
        (k) =>
          `<a class="social-link ${esc(k)}" href="${esc(links[k])}" target="_blank" rel="noopener noreferrer">${esc(labels[k])}</a>`
      );
    return items.length ? `<div class="social-links">${items.join("")}</div>` : "";
  }

  function topbar({ title, showBack, meta, showMenu = true }) {
    const brand = title != null ? title : `Cook<span>book</span>`;
    return `
      ${
        showMenu
          ? `<button type="button" class="menu-btn" data-action="open-drawer" aria-label="Open menu">☰</button>`
          : ""
      }
      ${showBack ? `<button class="back-btn" data-action="back" aria-label="Back">←</button>` : ""}
      <div class="brand">${brand}</div>
      <div class="topbar-spacer"></div>
      ${meta ? `<div class="topbar-meta">${esc(meta)}</div>` : ""}
    `;
  }

  function drawer({ active }) {
    const items = [
      { id: "recipes", label: "Recipes", hash: "#/", hint: "Browse cookbooks" },
      { id: "ingredients", label: "My Ingredients", hash: "#/ingredients", hint: "Scan & compare macros" },
    ];
    return `
      <div class="drawer-backdrop" data-action="close-drawer" hidden></div>
      <aside class="drawer" id="app-drawer" hidden aria-hidden="true">
        <div class="drawer-head">
          <div class="brand">Cook<span>book</span></div>
          <button type="button" class="text-btn" data-action="close-drawer">Close</button>
        </div>
        <p class="drawer-eyebrow">Navigate</p>
        <nav class="drawer-nav" aria-label="App sections">
          ${items
            .map(
              (it) => `
            <button type="button" class="drawer-link ${active === it.id ? "active" : ""}" data-action="nav" data-hash="${esc(it.hash)}">
              <span class="drawer-link-title">${esc(it.label)}</span>
              <span class="drawer-link-hint">${esc(it.hint)}</span>
            </button>`
            )
            .join("")}
        </nav>
        <p class="drawer-foot">Macros via Open Food Facts (ODbL). Personal pantry stays on this device.</p>
      </aside>
    `;
  }

  function macroTable(title, m) {
    if (!m) return `<div class="compare-col"><h4>${esc(title)}</h4><p class="lede">No data</p></div>`;
    return `
      <div class="compare-col">
        <h4>${esc(title)}</h4>
        <ul class="macro-stats">
          <li><span>Calories</span><strong>${m.calories != null ? esc(m.calories) : "—"}</strong></li>
          <li><span>Protein</span><strong>${m.protein != null ? `${esc(m.protein)}g` : "—"}</strong></li>
          <li><span>Carbs</span><strong>${m.carbs != null ? `${esc(m.carbs)}g` : "—"}</strong></li>
          <li><span>Fat</span><strong>${m.fat != null ? `${esc(m.fat)}g` : "—"}</strong></li>
        </ul>
      </div>`;
  }

  function ingredientsHome({ items, status, draft, recipes }) {
    const list = (items || [])
      .map((p) => {
        const m = p.macrosPer100g || {};
        return `
        <article class="pantry-card" data-id="${esc(p.id)}">
          <div class="pantry-card-main">
            ${p.image ? `<img class="pantry-thumb" src="${esc(p.image)}" alt="">` : `<div class="pantry-thumb placeholder"></div>`}
            <div>
              <h3>${esc(p.name)}</h3>
              <p class="pantry-meta">${esc(p.brand || "—")}${p.barcode ? ` · ${esc(p.barcode)}` : ""}</p>
              <p class="macros">${esc(macrosLine(m))} <span class="per">/ 100g</span></p>
            </div>
          </div>
          <div class="pantry-actions">
            <button type="button" class="btn ghost" data-action="compare-item" data-id="${esc(p.id)}">Compare</button>
            <button type="button" class="btn ghost danger" data-action="remove-item" data-id="${esc(p.id)}">Remove</button>
          </div>
        </article>`;
      })
      .join("");

    return `
      <div class="view-ingredients" data-view="ingredients">
        <header class="ing-hero">
          <p class="eyebrow">My Ingredients</p>
          <h1>Scan what you actually buy</h1>
          <p class="lede">Barcode → Open Food Facts macros. Then open a recipe and tap My ingredient on a line to match what you scanned.</p>
        </header>

        <div class="ing-actions">
          <button type="button" class="btn primary" data-action="open-scanner">Scan barcode</button>
          <button type="button" class="btn ghost" data-action="toggle-manual-entry">Enter barcode</button>
          <button type="button" class="btn ghost" data-action="toggle-ocr">OCR label photo</button>
        </div>

        <div class="panel manual-panel" id="manual-entry" hidden>
          <label class="field">
            <span>Barcode number</span>
            <input type="text" inputmode="numeric" id="manual-barcode" placeholder="e.g. 3017620422003" autocomplete="off">
          </label>
          <button type="button" class="btn primary" data-action="lookup-barcode">Look up</button>
          <p class="hint">Sample known in OFF: <button type="button" class="text-btn" data-action="fill-sample-barcode">3017620422003</button> (Nutella)</p>
        </div>

        <div class="panel ocr-panel" id="ocr-entry" hidden>
          <label class="field">
            <span>Nutrition facts photo</span>
            <input type="file" accept="image/*" capture="environment" id="ocr-file">
          </label>
          <button type="button" class="btn primary" data-action="run-ocr">Read label with Tesseract</button>
          <p class="hint">Confirm or edit macros before saving.</p>
        </div>

        <div class="panel scanner-panel" id="scanner-panel" hidden>
          <div id="barcode-reader" class="barcode-reader"></div>
          <div id="qr-file-helper" hidden></div>
          <label class="field camera-picker" id="camera-picker-wrap">
            <span>Camera</span>
            <select id="camera-select">
              <option value="">Select camera…</option>
            </select>
          </label>
          <p class="camera-error" id="camera-error" hidden></p>
          <div class="scanner-toolbar">
            <label class="btn ghost file-btn">Upload barcode image
              <input type="file" accept="image/*" id="barcode-file" hidden>
            </label>
            <button type="button" class="btn ghost" data-action="close-scanner">Close camera</button>
          </div>
          <p class="hint">Tries the rear camera first (ideal environment, then back/rear deviceId). Camera list stays available if rear fails. Hold the barcode in the wide scan box (EAN-13, UPC-A, Code-128).</p>
        </div>

        <div class="status-line" id="scan-status" role="status">${esc(status || "")}</div>

        <div class="panel draft-panel" id="draft-panel" ${draft ? "" : "hidden"}>
          ${
            draft
              ? `
            <h2>${esc(draft.name || "Product")}</h2>
            <p class="pantry-meta">${esc(draft.brand || "")}${draft.barcode ? ` · ${esc(draft.barcode)}` : ""} · ${esc(draft.source || "")}</p>
            <div class="macro-row">
              ${[
                ["Cal/100g", draft.macrosPer100g?.calories],
                ["P", draft.macrosPer100g?.protein != null ? `${draft.macrosPer100g.protein}g` : null],
                ["C", draft.macrosPer100g?.carbs != null ? `${draft.macrosPer100g.carbs}g` : null],
                ["F", draft.macrosPer100g?.fat != null ? `${draft.macrosPer100g.fat}g` : null],
              ]
                .filter(([, v]) => v != null)
                .map(
                  ([lbl, val]) =>
                    `<div class="macro-pill"><div class="val">${esc(val)}</div><div class="lbl">${esc(lbl)}</div></div>`
                )
                .join("")}
            </div>
            <div class="draft-edit" ${draft.needsConfirm ? "" : "hidden"}>
              <p class="hint">Edit OCR / manual macros (per 100g)</p>
              <div class="macro-edit-grid">
                <label>Cal <input type="number" data-draft-field="calories" value="${esc(draft.macrosPer100g?.calories ?? "")}"></label>
                <label>Protein <input type="number" data-draft-field="protein" value="${esc(draft.macrosPer100g?.protein ?? "")}"></label>
                <label>Carbs <input type="number" data-draft-field="carbs" value="${esc(draft.macrosPer100g?.carbs ?? "")}"></label>
                <label>Fat <input type="number" data-draft-field="fat" value="${esc(draft.macrosPer100g?.fat ?? "")}"></label>
              </div>
              <label class="field">Name <input type="text" data-draft-field="name" value="${esc(draft.name || "")}"></label>
            </div>
            <div class="pantry-actions">
              <button type="button" class="btn primary" data-action="save-draft">Save to My Ingredients</button>
              <button type="button" class="btn ghost" data-action="dismiss-draft">Dismiss</button>
            </div>`
              : ""
          }
        </div>

        <section class="panel">
          <div class="panel-head">
            <h2>Saved (${(items || []).length})</h2>
            ${(items || []).length ? `<button type="button" class="text-btn" data-action="clear-pantry">Clear all</button>` : ""}
          </div>
          ${list || `<p class="lede">Nothing saved yet. Scan a barcode or enter one manually.</p>`}
        </section>

        <section class="panel" id="compare-panel">
          <div class="panel-head"><h2>Use in a recipe</h2></div>
          <p class="lede">Open any recipe and tap <strong>My ingredient</strong> on a line. The app only offers pantry items that fit that line (milk won’t show up on chicken, etc.) and compares your scanned macros to the recipe’s assumed values.</p>
        </section>
      </div>
    `;
  }

  function compareResultHtml({ ingredientLine, grams, assumedScaled, actualScaled, delta, assumedName, actualName }) {
    const Compare = window.CookbookCompare;
    const d = delta || {};
    return `
      <div class="compare-grid">
        ${macroTable(`Assumed (recipe ingredient)`, assumedScaled)}
        ${macroTable(`Actual (your product)`, actualScaled)}
      </div>
      <p class="compare-context">
        Line: <strong>${esc(ingredientLine)}</strong>
        ${grams ? ` · scaled to <strong>${esc(Math.round(grams))}g</strong>` : " · no grams found; showing per-100g"}
      </p>
      <p class="compare-context">Assumed source: ${esc(assumedName || "—")} · Actual: ${esc(actualName || "—")}</p>
      <ul class="delta-row">
        <li>Δ Cal <strong>${esc(Compare.formatDelta(d.calories))}</strong></li>
        <li>Δ P <strong>${esc(Compare.formatDelta(d.protein, "g"))}</strong></li>
        <li>Δ C <strong>${esc(Compare.formatDelta(d.carbs, "g"))}</strong></li>
        <li>Δ F <strong>${esc(Compare.formatDelta(d.fat, "g"))}</strong></li>
      </ul>
    `;
  }

  function browse({ recipes, sections, section, diet, query }) {
    const dietChips = [
      { id: "all", label: "All diets" },
      { id: "vegetarian", label: "Vegetarian" },
      { id: "adaptable", label: "Veg adaptable" },
    ];
    const sectionChips = [
      { name: "all", label: "All" },
      ...sections.map((s) => ({ name: s.name, label: s.name })),
    ];

    const cards = recipes
      .map((r, i) => {
        const dietBadge = r.isVegetarian
          ? `<span class="badge veg">Veg</span>`
          : r.substitutions?.length
            ? `<span class="badge swap">Swaps</span>`
            : "";
        return `
      <article class="recipe-card" data-action="open-recipe" data-id="${esc(r.id)}" tabindex="0" role="link" style="animation-delay:${Math.min(i, 12) * 0.03}s">
        <div class="thumb-wrap">
          ${r.image ? `<img class="thumb" src="${esc(r.image)}" alt="" loading="lazy">` : `<div class="thumb placeholder"></div>`}
        </div>
        <div class="body">
          <div class="badge-row">
            <span class="badge ${esc(r.bookId)}">${esc(bookLabel[r.bookId] || r.bookId)}</span>
            <span class="badge">${esc(r.section)}</span>
            ${dietBadge}
          </div>
          <h3>${esc(r.title)}</h3>
          <div class="macros">${esc(macrosLine(r.macros))}</div>
        </div>
      </article>`;
      })
      .join("");

    return `
      <div class="view-browse" data-view="browse">
        <div class="controls">
          <input class="search" type="search" inputmode="search" enterkeyhint="search" placeholder="Search recipes or ingredients…" value="${esc(query)}" data-action="search" autocomplete="off">
          <div class="chips-scroller">
            <div class="chips diet-chips" role="group" aria-label="Diet filters">
              ${dietChips
                .map(
                  (c) => `
                <button type="button" class="chip ${c.id === diet ? "active" : ""}" data-action="set-diet" data-diet="${c.id}" aria-pressed="${c.id === diet ? "true" : "false"}">${esc(c.label)}</button>`
                )
                .join("")}
            </div>
          </div>
          <div class="chips-scroller">
            <div class="chips" role="group" aria-label="Categories">
              ${sectionChips
                .map(
                  (c) => `
                <button type="button" class="chip ${c.name === section ? "active" : ""}" data-action="set-section" data-section="${esc(c.name)}" aria-pressed="${c.name === section ? "true" : "false"}">${esc(c.label)}</button>`
                )
                .join("")}
            </div>
          </div>
        </div>
        <div class="results-meta">${recipes.length} recipe${recipes.length === 1 ? "" : "s"}</div>
        ${
          recipes.length
            ? `<div class="recipe-grid" data-layout="responsive-grid">${cards}</div>`
            : `<div class="empty">No recipes match. Try another filter or clear search.</div>`
        }
      </div>
    `;
  }

  function detail(
    recipe,
    {
      useSubs = false,
      stepIndex = 0,
      openGroups = null,
      pantryItems = [],
      lineMatches = {},
      pantryPick = null,
    } = {}
  ) {
    const Search = window.CookbookSearch;
    const Compare = window.CookbookCompare;
    const m = recipe.macros || {};
    const macroPills = [
      m.calories != null ? ["Cal", m.calories] : null,
      m.protein != null ? ["Protein", `${m.protein}g`] : null,
      m.carbs != null ? ["Carbs", `${m.carbs}g`] : null,
      m.fat != null ? ["Fat", `${m.fat}g`] : null,
    ].filter(Boolean);

    const hasSubs = !!(recipe.substitutions && recipe.substitutions.length);
    const rawIngredients = useSubs && hasSubs
      ? Search.applySubstitutions(recipe.ingredients || [], recipe.substitutions)
      : recipe.ingredients || [];
    const groups = Search.groupIngredients(rawIngredients);
    const steps = recipe.steps || [];
    const safeStep = Math.max(0, Math.min(stepIndex, Math.max(steps.length - 1, 0)));
    const openSet = openGroups instanceof Set ? openGroups : new Set(groups.map((_, i) => i));
    const pantryCount = (pantryItems || []).length;

    let flatIdx = 0;
    const groupHtml = groups
      .map((g, i) => {
        const open = openSet.has(i);
        const itemsHtml = g.items
          .map((item) => {
            const lineIndex = flatIdx++;
            const match = lineMatches?.[lineIndex];
            const picking = pantryPick && Number(pantryPick.lineIndex) === lineIndex;
            let ranked = { matches: [], weak: [], excluded: [], cleaned: item };
            if (picking && Compare?.rankPantryForLine) {
              ranked = Compare.rankPantryForLine(item, pantryItems || []);
            }
            const matchBtns = (ranked.matches || [])
              .map(
                (r) => `
              <button type="button" class="btn ghost pantry-pick-btn" data-action="apply-pantry"
                data-line-index="${lineIndex}" data-product-id="${esc(r.item.id)}">
                ${esc(r.item.name)}${r.item.brand ? ` · ${esc(r.item.brand)}` : ""}
              </button>`
              )
              .join("");
            const weakNote =
              !(ranked.matches || []).length && pantryCount
                ? `<p class="hint">No close pantry match for “${esc(ranked.cleaned || item)}” (e.g. milk is hidden on meat lines). <button type="button" class="text-btn" data-action="nav" data-hash="#/ingredients">Scan one</button> or show weak matches below.</p>
                   <div class="pantry-pick-list weak">
                     ${(ranked.weak || [])
                       .slice(0, 6)
                       .map(
                         (r) => `
                       <button type="button" class="btn ghost pantry-pick-btn" data-action="apply-pantry"
                         data-line-index="${lineIndex}" data-product-id="${esc(r.item.id)}">
                         ${esc(r.item.name)}${r.item.brand ? ` · ${esc(r.item.brand)}` : ""}
                       </button>`
                       )
                       .join("") || `<p class="hint">Pantry is empty for this line.</p>`}
                   </div>`
                : "";

            return `
            <li class="ing-line ${match ? "has-match" : ""} ${picking ? "picking" : ""}" data-line-index="${lineIndex}">
              <div class="ing-line-main">
                <span class="ing-text">${esc(item)}</span>
                <button type="button" class="text-btn" data-action="match-pantry" data-line-index="${lineIndex}"
                  data-line="${esc(item)}">${match ? "Change" : "My ingredient"}</button>
              </div>
              ${
                match
                  ? `<div class="ing-match-summary">Using <strong>${esc(match.productName)}</strong>
                       <button type="button" class="text-btn" data-action="clear-pantry-match" data-line-index="${lineIndex}">Clear</button>
                     </div>
                     <div class="ing-match-result">${match.resultHtml || ""}</div>`
                  : ""
              }
              ${
                picking
                  ? `<div class="pantry-pick-sheet" id="pantry-pick-sheet">
                       <p class="pantry-pick-title">Your ingredients for this line</p>
                       <p class="hint">Only pantry items that fit this ingredient are listed — dairy stays off meat lines, etc.</p>
                       ${
                         pantryCount === 0
                           ? `<p class="lede">No saved ingredients yet. <button type="button" class="text-btn" data-action="nav" data-hash="#/ingredients">Scan in My Ingredients</button></p>`
                           : (ranked.matches || []).length
                             ? `<div class="pantry-pick-list">${matchBtns}</div>`
                             : weakNote
                       }
                       <button type="button" class="btn ghost" data-action="cancel-pantry-pick">Cancel</button>
                     </div>`
                  : ""
              }
            </li>`;
          })
          .join("");
        return `
        <details class="ing-group" data-group="${i}" ${open ? "open" : ""}>
          <summary>
            <span>${esc(g.title)}</span>
            <span class="ing-count">${g.items.length}</span>
          </summary>
          <ul class="ing-lines">
            ${itemsHtml}
          </ul>
        </details>`;
      })
      .join("");

    const subList = hasSubs
      ? `<ul class="sub-list">${recipe.substitutions
          .map((s) => `<li><span class="from">${esc(s.from)}</span> → <span class="to">${esc(s.to)}</span></li>`)
          .join("")}</ul>`
      : "";

    const stepPanel =
      steps.length === 0
        ? `<p class="lede">No steps extracted for this recipe yet.</p>`
        : `
      <div class="cook-panel" data-cook>
        <div class="cook-progress" aria-hidden="true">
          <div class="cook-progress-bar" style="width:${((safeStep + 1) / steps.length) * 100}%"></div>
        </div>
        <div class="cook-meta">Step ${safeStep + 1} of ${steps.length}</div>
        <p class="cook-step">${esc(steps[safeStep])}</p>
        <div class="cook-nav">
          <button type="button" class="btn ghost" data-action="step-prev" ${safeStep === 0 ? "disabled" : ""}>Previous</button>
          <button type="button" class="btn primary" data-action="step-next" ${safeStep >= steps.length - 1 ? "disabled" : ""}>Next step</button>
        </div>
        <details class="all-steps">
          <summary>Show all steps</summary>
          <ol>${steps.map((s, i) => `<li class="${i === safeStep ? "current" : ""}">${esc(s)}</li>`).join("")}</ol>
        </details>
      </div>`;

    return `
      <div class="view-detail" data-view="detail">
        <article class="detail" data-screen="recipe-detail">
          <div class="detail-hero">
            ${
              recipe.image
                ? `<img src="${esc(recipe.image)}" alt="${esc(recipe.title)}" width="800" height="500">`
                : `<div class="thumb placeholder"></div>`
            }
          </div>
          <div class="detail-kicker">
            <span class="badge ${esc(recipe.bookId)}">${esc(bookLabel[recipe.bookId] || recipe.bookId)}</span>
            <span class="badge">${esc(recipe.section)}</span>
            ${recipe.isVegetarian ? `<span class="badge veg">Vegetarian</span>` : ""}
          </div>
          <h1>${esc(recipe.title)}</h1>
          ${recipe.description ? `<p class="lede">${esc(recipe.description)}</p>` : ""}
          ${socialLinks(recipe.links)}
          ${
            macroPills.length
              ? `<div class="macro-row">${macroPills
                  .map(
                    ([lbl, val]) => `
                <div class="macro-pill"><div class="val">${esc(val)}</div><div class="lbl">${esc(lbl)}</div></div>`
                  )
                  .join("")}</div>`
              : ""
          }

          ${
            hasSubs
              ? `<div class="swap-bar">
                  <label class="swap-toggle">
                    <input type="checkbox" data-action="toggle-subs" ${useSubs ? "checked" : ""}>
                    <span>Show vegetarian substitutions</span>
                  </label>
                  ${useSubs ? subList : ""}
                </div>`
              : recipe.isVegetarian
                ? `<div class="swap-bar note">Already vegetarian — no meat, seafood, or egg swaps needed.</div>`
                : ""
          }

          <div class="detail-grid" data-layout="responsive-detail">
            <section class="panel">
              <div class="panel-head">
                <h2>Ingredients</h2>
                <div class="panel-actions">
                  <button type="button" class="text-btn" data-action="expand-all">Expand all</button>
                  <button type="button" class="text-btn" data-action="collapse-all">Collapse</button>
                </div>
              </div>
              <div class="ing-groups">
                ${groupHtml || `<p class="lede">Ingredients coming soon.</p>`}
              </div>
            </section>
            <section class="panel">
              <div class="panel-head"><h2>Cook step by step</h2></div>
              ${stepPanel}
            </section>
          </div>
        </article>
      </div>
    `;
  }

  return { topbar, browse, detail, drawer, ingredientsHome, compareResultHtml, bookLabel, macrosLine };
})();
