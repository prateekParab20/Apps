# Cookbook browser (starting point)

Lightweight recipe browser for **Jalal’s Cookbook** and **The Meal Prep Cookbook**.

## Structure

```
foodApp/
  index.html          # shell
  styles.css          # visual system
  app.js              # hash routes + state
  lib/search.js       # filter / sections / byId
  lib/render.js       # home, browse, detail markup
  data/books.js       # book metadata (window.COOKBOOK_BOOKS)
  data/recipes.js     # recipe records (window.COOKBOOK_RECIPES)
  media/recipes/      # page stills from the PDFs
```

## Routes

- `#/` — pick a book (or all)
- `#/browse/:bookId` — search + section chips + cards (`all` | `jalal` | `mealprep`)
- `#/recipe/:id` — full recipe

## Add a recipe

Append an object to `COOKBOOK_RECIPES` in `data/recipes.js` and drop an image in `media/recipes/`.

Social video links from the PDFs live on each recipe as:

```js
links: {
  youtube: "https://...",
  instagram: "https://...",
  tiktok: "https://..."
}
```

Optional future field for veg swaps:

```js
substitutions: [{ from: "chicken breast", to: "extra-firm tofu" }]
```

## Local preview

```bash
python3 -m http.server 8765 --bind 127.0.0.1 -d foodApp
```
