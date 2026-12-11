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

  function topbar({ title, showBack, meta }) {
    return `
      ${showBack ? `<button class="back-btn" data-action="back" aria-label="Back">←</button>` : ""}
      <div class="brand">${title || `Cook<span>book</span>`}</div>
      <div class="topbar-spacer"></div>
      ${meta ? `<div class="topbar-meta">${esc(meta)}</div>` : ""}
    `;
  }

  function home(books, total, vegCount) {
    const tiles = [
      {
        id: "all",
        className: "all",
        eyebrow: "Both books",
        title: "All recipes",
        body: "Search, filter, and cook interactively.",
        count: `${total} recipes`,
      },
      ...books.map((b) => ({
        id: b.id,
        className: b.id,
        eyebrow: "Cookbook",
        title: b.title,
        body: b.subtitle,
        count: `${b.recipeCount} recipes`,
      })),
    ];

    return `
      <div class="view-home" data-view="home">
        <section class="hero">
          <h1>Cook from the books.</h1>
          <p>Interactive recipes from Jalal’s Cookbook and The Meal Prep Cookbook — tap a card, expand ingredients, cook step by step.</p>
        </section>
        <div class="book-grid">
          ${tiles
            .map(
              (t) => `
            <button type="button" class="book-tile ${t.className}" data-action="open-book" data-book="${t.id}">
              <div class="eyebrow">${esc(t.eyebrow)}</div>
              <h2>${esc(t.title)}</h2>
              <p>${esc(t.body)}</p>
              <div class="count">${esc(t.count)}</div>
            </button>`
            )
            .join("")}
        </div>
        <button type="button" class="veg-cta" data-action="open-book" data-book="all" data-diet="vegetarian">
          <span class="veg-cta-label">Vegetarian filter</span>
          <span class="veg-cta-meta">${vegCount} recipes marked vegetarian · others support swaps</span>
        </button>
      </div>
    `;
  }

  function browse({ recipes, sections, bookId, section, diet, query, bookTitle }) {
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
          <div class="chips diet-chips" role="group" aria-label="Diet filters">
            ${dietChips
              .map(
                (c) => `
              <button type="button" class="chip ${c.id === diet ? "active" : ""}" data-action="set-diet" data-diet="${c.id}" aria-pressed="${c.id === diet ? "true" : "false"}">${esc(c.label)}</button>`
              )
              .join("")}
          </div>
          <div class="chips" role="group" aria-label="Categories">
            ${sectionChips
              .map(
                (c) => `
              <button type="button" class="chip ${c.name === section ? "active" : ""}" data-action="set-section" data-section="${esc(c.name)}" aria-pressed="${c.name === section ? "true" : "false"}">${esc(c.label)}</button>`
              )
              .join("")}
          </div>
        </div>
        <div class="results-meta">${recipes.length} recipe${recipes.length === 1 ? "" : "s"}${bookTitle ? ` · ${esc(bookTitle)}` : ""}</div>
        ${
          recipes.length
            ? `<div class="recipe-grid">${cards}</div>`
            : `<div class="empty">No recipes match. Try another filter or clear search.</div>`
        }
      </div>
    `;
  }

  function detail(recipe, { useSubs = false, stepIndex = 0, openGroups = null } = {}) {
    const Search = window.CookbookSearch;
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

    const groupHtml = groups
      .map((g, i) => {
        const open = openSet.has(i);
        return `
        <details class="ing-group" data-group="${i}" ${open ? "open" : ""}>
          <summary>
            <span>${esc(g.title)}</span>
            <span class="ing-count">${g.items.length}</span>
          </summary>
          <ul>
            ${g.items.map((item) => `<li>${esc(item)}</li>`).join("")}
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

          <div class="detail-grid">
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

  return { topbar, home, browse, detail, bookLabel };
})();
