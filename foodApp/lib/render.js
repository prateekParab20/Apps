/**
 * DOM render helpers. Keep presentation here; state lives in app.js.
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
    if (!m || !m.calories) return "";
    const parts = [`${m.calories} cal`];
    if (m.protein != null) parts.push(`${m.protein}g P`);
    if (m.carbs != null) parts.push(`${m.carbs}g C`);
    if (m.fat != null) parts.push(`${m.fat}g F`);
    return parts.join(" · ");
  }

  const LINK_LABELS = {
    youtube: "YouTube",
    instagram: "Instagram",
    tiktok: "TikTok",
    other: "Watch",
  };

  function socialLinks(links, { compact = false } = {}) {
    if (!links || !Object.keys(links).length) return "";
    const order = ["youtube", "instagram", "tiktok", "other"];
    const items = order
      .filter((k) => links[k])
      .map((k) => {
        const label = LINK_LABELS[k] || k;
        const text = compact ? label[0] : label;
        return `<a class="social-link ${esc(k)}" href="${esc(links[k])}" target="_blank" rel="noopener noreferrer" aria-label="${esc(label)}" title="${esc(label)}">${esc(text)}</a>`;
      });
    if (!items.length) return "";
    return `<div class="social-links${compact ? " compact" : ""}">${items.join("")}</div>`;
  }

  function topbar({ title, showBack, meta }) {
    return `
      ${showBack ? `<button class="back-btn" data-action="back" aria-label="Back">←</button>` : ""}
      <div class="brand">${title || `Cook<span>book</span>`}</div>
      <div class="topbar-spacer"></div>
      ${meta ? `<div class="topbar-meta">${esc(meta)}</div>` : ""}
    `;
  }

  function home(books, total) {
    const tiles = [
      {
        id: "all",
        className: "all",
        eyebrow: "Both books",
        title: "All recipes",
        body: "Search and browse every dish in one place.",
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
      <section class="hero">
        <h1>Cook from the books.</h1>
        <p>A clean browser for Jalal’s Cookbook and The Meal Prep Cookbook — pick a book, filter by section, open a recipe.</p>
      </section>
      <div class="book-grid">
        ${tiles
          .map(
            (t) => `
          <button class="book-tile ${t.className}" data-action="open-book" data-book="${t.id}">
            <div class="eyebrow">${esc(t.eyebrow)}</div>
            <h2>${esc(t.title)}</h2>
            <p>${esc(t.body)}</p>
            <div class="count">${esc(t.count)}</div>
          </button>`
          )
          .join("")}
      </div>
    `;
  }

  function browse({ recipes, sections, bookId, section, query, bookTitle }) {
    const chips = [
      { name: "all", label: "All" },
      ...sections.map((s) => ({ name: s.name, label: s.name })),
    ];

    const cards = recipes
      .map(
        (r, i) => `
      <article class="recipe-card" data-action="open-recipe" data-id="${esc(r.id)}" tabindex="0" role="link" style="animation-delay:${Math.min(i, 12) * 0.03}s">
        ${r.image ? `<img class="thumb" src="${esc(r.image)}" alt="" loading="lazy">` : `<div class="thumb"></div>`}
        <div class="body">
          <div class="badge-row">
            <span class="badge ${esc(r.bookId)}">${esc(bookLabel[r.bookId] || r.bookId)}</span>
            <span class="badge">${esc(r.section)}</span>
          </div>
          <h3>${esc(r.title)}</h3>
          <div class="macros">${esc(macrosLine(r.macros))}</div>
          ${socialLinks(r.links, { compact: true })}
        </div>
      </article>`
      )
      .join("");

    return `
      <div class="controls">
        <input class="search" type="search" placeholder="Search recipes or ingredients…" value="${esc(query)}" data-action="search" autocomplete="off">
        <div class="chips">
          ${chips
            .map(
              (c) => `
            <button class="chip ${c.name === section ? "active" : ""}" data-action="set-section" data-section="${esc(c.name)}">${esc(c.label)}</button>`
            )
            .join("")}
        </div>
      </div>
      <div class="results-meta">${recipes.length} recipe${recipes.length === 1 ? "" : "s"}${bookTitle ? ` in ${esc(bookTitle)}` : ""}</div>
      ${
        recipes.length
          ? `<div class="recipe-grid">${cards}</div>`
          : `<div class="empty">No recipes match. Try another section or clear search.</div>`
      }
    `;
  }

  function detail(recipe) {
    const m = recipe.macros || {};
    const macroPills = [
      m.calories != null ? ["Cal", m.calories] : null,
      m.protein != null ? ["Protein", `${m.protein}g`] : null,
      m.carbs != null ? ["Carbs", `${m.carbs}g`] : null,
      m.fat != null ? ["Fat", `${m.fat}g`] : null,
    ].filter(Boolean);

    const ingredients = (recipe.ingredients || [])
      .map((x) => `<li>${esc(x)}</li>`)
      .join("");
    const steps = (recipe.steps || [])
      .map((x) => `<li>${esc(x)}</li>`)
      .join("");

    return `
      <article class="detail">
        ${
          recipe.image
            ? `<div class="detail-hero"><img src="${esc(recipe.image)}" alt="${esc(recipe.title)}"></div>`
            : ""
        }
        <div class="detail-kicker">
          <span class="badge ${esc(recipe.bookId)}">${esc(bookLabel[recipe.bookId] || recipe.bookId)}</span>
          <span class="badge">${esc(recipe.section)}</span>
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
        <div class="detail-grid">
          <section class="panel">
            <h2>Ingredients</h2>
            ${ingredients ? `<ul>${ingredients}</ul>` : `<p class="lede">Ingredients coming soon for this page.</p>`}
          </section>
          <section class="panel">
            <h2>How to make</h2>
            ${steps ? `<ol>${steps}</ol>` : `<p class="lede">Steps coming soon for this page.</p>`}
          </section>
        </div>
        <p class="ext-note">Starting point: add a <code>substitutions</code> field on any recipe later for vegetarian swaps — the detail view can read it without restructuring.</p>
      </article>
    `;
  }

  return { topbar, home, browse, detail, bookLabel };
})();
