#!/usr/bin/env node
/**
 * Build a trimmed coffee catalog from CQI arabica_data_cleaned.csv.
 * Source: https://github.com/jldbc/coffee-quality-database
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const csvPath = process.argv[2] || "/tmp/arabica.csv";
const outPath = join(__dirname, "../public/data/coffees.json");

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') {
        inQuotes = false;
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((x) => x !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += c;
    }
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const rows = parseCsv(readFileSync(csvPath, "utf8"));
const header = rows[0];
const idx = Object.fromEntries(header.map((h, i) => [h.replace(/^"|"$/g, ""), i]));

const coffees = [];
for (let r = 1; r < rows.length; r++) {
  const row = rows[r];
  const get = (k) => (row[idx[k]] ?? "").trim();
  const total = num(get("Total.Cup.Points"));
  if (total == null || total < 70) continue;

  const country = get("Country.of.Origin") || "Unknown";
  const farm = get("Farm.Name") || get("Producer") || get("Owner") || "Unknown farm";
  const region = get("Region") || "";
  const variety = get("Variety") || "";
  const process = get("Processing.Method") || "Unknown";
  const id = `cqi-${r}`;

  coffees.push({
    id,
    source: "cqi",
    name: farm
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .slice(0, 64),
    country,
    region,
    variety,
    process,
    altitudeMean: num(get("altitude_mean_meters")),
    harvestYear: get("Harvest.Year"),
    aroma: num(get("Aroma")),
    flavor: num(get("Flavor")),
    aftertaste: num(get("Aftertaste")),
    acidity: num(get("Acidity")),
    body: num(get("Body")),
    balance: num(get("Balance")),
    sweetness: num(get("Sweetness")),
    totalCupPoints: total,
  });
}

coffees.sort((a, b) => b.totalCupPoints - a.totalCupPoints);

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(coffees, null, 0));
console.log(`Wrote ${coffees.length} coffees → ${outPath}`);
