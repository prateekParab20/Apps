# Cookbook browser (interactive starting point)

Interactive recipe app for **Jalal’s Cookbook** and **The Meal Prep Cookbook**.

## What it does

- Tappable recipe cards with **food photos** (not full PDF page screenshots)
- Search + category chips + **diet filters** (All / Vegetarian / Veg adaptable)
- Expandable ingredient groups (tap to open/collapse)
- **Step-by-step cook mode** with progress + previous/next
- Vegetarian substitution toggle on adaptable recipes
- Original YouTube / Instagram / TikTok links from the PDFs

## Vegetarian definition

**Vegetarian** means no meat, poultry, fish, seafood, or eggs (and no gelatin/rennet). Dairy and honey are allowed. Recipes with eggs or animal flesh are tagged **Veg adaptable** when substitutions exist (tofu scramble, flax egg, aquafaba, plant meat, egg-free noodles, etc.).

## Structure

```
foodApp/
  index.html          # shell
  styles.css          # visual system
  app.js              # routes + interactive state
  lib/search.js       # filters, ingredient grouping, swaps
  lib/render.js       # home / browse / detail UI
  data/books.js
  data/recipes.js     # recipes + links + substitutions
  media/recipes/      # cropped food hero photos
```

## Routes

- `#/` — all recipes (search, diet filters, categories)
- `#/recipe/:id` — interactive recipe

Legacy `#/browse/...` URLs redirect to `#/`.

## Recipe fields

```js
{
  id, bookId, section, title, image, description,
  macros, ingredients, steps, links,
  isVegetarian,
  substitutions: [{ from, to }]
}
```

## Local preview

```bash
python3 -m http.server 8765 --bind 127.0.0.1 -d foodApp
```
