#!/usr/bin/env node
/**
 * Refresh Counter Culture entries in public/data/specialty.json
 * from their public Shopify products.json (open storefront listing).
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const out = join(__dirname, "../public/data/specialty.json");

const res = await fetch(
  "https://counterculturecoffee.com/collections/coffee/products.json?limit=250",
  { headers: { "User-Agent": "Brewsense/0.1 specialty catalog builder" } },
);
if (!res.ok) throw new Error(`CCC fetch ${res.status}`);
const data = await res.json();

function roastLevel(tags, title) {
  const joined = `${(tags || []).join(" ")} ${title}`.toLowerCase();
  let caffeine = /decaf/.test(joined) && !/half/.test(joined) ? "decaf" : "caf";
  const order = [
    ["roastlevel__dark-roast", "dark"],
    ["roastlevel__medium-dark-roast", "medium-dark"],
    ["roastlevel__medium-light-roast", "medium"],
    ["roastlevel__medium-roast", "medium"],
    ["roastlevel__light-roast", "light"],
  ];
  let roast = "medium";
  for (const [tag, level] of order) {
    if ((tags || []).includes(tag)) {
      roast = level;
      break;
    }
  }
  return { roast, caffeine };
}

const rows = [];
for (const p of data.products || []) {
  const tags = p.tags || [];
  const title = p.title || "";
  if (/subscription|bundle|bulk coffee|gift card/i.test(title)) continue;
  if (tags.includes("bundle")) continue;
  const { roast, caffeine: caf0 } = roastLevel(tags, title);
  let caffeine = caf0;
  let process = tags.some((t) => /blend|year-round-blend/.test(t))
    ? "Blend"
    : "Single origin";
  if (/decaf/i.test(title) || tags.includes("decaf")) {
    process = /swiss/i.test(title) ? "Swiss Water Decaf" : "Decaf";
    caffeine = "decaf";
  }
  if (/half-caff|half caff/i.test(title)) {
    process = "Half-caff blend";
    caffeine = "caf";
  }
  let origin = "";
  for (const t of tags) {
    if (
      t.startsWith("origin__") &&
      !t.includes("year-round") &&
      !t.includes("single-origin")
    ) {
      origin = t
        .split("__")[1]
        .split("-")
        .map((w) => w[0].toUpperCase() + w.slice(1))
        .join(" ");
      break;
    }
  }
  const acidity = { light: 8.4, medium: 7.6, "medium-dark": 7.3, dark: 7.0 }[
    roast
  ];
  const body = { light: 7.4, medium: 7.8, "medium-dark": 8.1, dark: 8.4 }[roast];
  const name = title.split("–")[0].split("- SOLD")[0].trim();
  const aliases = [
    name.toLowerCase(),
    name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(),
  ];
  if (/forty-six/i.test(p.handle) || /^forty-six$/i.test(name)) {
    aliases.push(
      "forty six",
      "46",
      "forty-six",
      "counter culture 46",
      "counter culture forty six",
    );
  }
  rows.push({
    id: `spec-ccc-${p.handle}`,
    source: "specialty",
    name,
    brand: "Counter Culture Coffee",
    country: origin || "Blend",
    region: "Counter Culture",
    variety: "",
    process,
    altitudeMean: null,
    harvestYear: "",
    aroma: null,
    flavor: null,
    aftertaste: null,
    acidity,
    body,
    balance: null,
    sweetness: null,
    totalCupPoints: 0,
    caffeine,
    roastHint: roast,
    aliases: [...new Set(aliases)].sort(),
    url: `https://counterculturecoffee.com/products/${p.handle}`,
  });
}

const seen = new Set();
const outRows = [];
for (const r of rows.sort((a, b) => a.name.localeCompare(b.name))) {
  const key = r.name.toLowerCase();
  if (seen.has(key)) continue;
  seen.add(key);
  outRows.push(r);
}

writeFileSync(out, `${JSON.stringify(outRows, null, 2)}\n`);
console.log(`Wrote ${outRows.length} specialty coffees → ${out}`);
