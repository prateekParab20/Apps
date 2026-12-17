import type { MerakiRecipe } from "../types";

/**
 * Open Brewsense recipe payload + MCT handoff helpers.
 *
 * Meraki CoffeeSense uses MIFARE Classic 1K. The proprietary sector byte layout
 * is community-observed (unofficial). Until a verified encoder ships, we export:
 *  1) Open JSON (our format)
 *  2) A Brewsense profile text for MCT / Rotary Pumpers handoff
 *  3) An MCT dump skeleton with Sector 0 left empty/unwritten and Sector 1+
 *     holding a clearly marked Brewsense profile block (ASCII) so the Android
 *     write workflow is complete end-to-end. Machine compatibility for the
 *     binary CoffeeSense schema requires the community encoder or RP generator.
 */

function slug(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

export function recipeFilename(recipe: MerakiRecipe, ext: string) {
  return `brewsense-${slug(recipe.beanLabel)}-${recipe.drink}.${ext}`;
}

export function toOpenRecipeJson(recipe: MerakiRecipe): string {
  return JSON.stringify(
    {
      format: "brewsense.coffeesense.profile",
      version: 1,
      disclaimer:
        "Unofficial. Not affiliated with Meraki. AS IS. CoffeeSense binary compatibility is community-observed and may change with firmware.",
      meraki: {
        doseGrams: recipe.doseGrams,
        grindSize: recipe.grindSize,
        brewTempC: recipe.brewTempC,
        yieldGrams: recipe.yieldGrams,
        ratio: recipe.ratio,
        roastLevel: recipe.roastLevel,
        beanLabel: recipe.beanLabel,
        tastingNotes: recipe.tastingNotes,
        drink: recipe.drink,
        targetTimeSecMin: recipe.targetTimeSecMin,
        targetTimeSecMax: recipe.targetTimeSecMax,
        preInfusion: recipe.preInfusion,
        preInfusionBar: recipe.preInfusionBar,
        preInfusionSec: recipe.preInfusionSec,
        groupHeadTempC: recipe.groupHeadTempC,
        milkTempC: recipe.milkTempC ?? null,
        steamLevel: recipe.steamLevel ?? null,
        milkGrams: recipe.milkGrams ?? null,
        hotWaterGrams: recipe.hotWaterGrams ?? null,
      },
      writeGuide: {
        tag: "MIFARE Classic 1K",
        tool: "MIFARE Classic Tool (Android)",
        leaveSector0: true,
        tapOn: "Meraki CoffeeSense pad",
      },
    },
    null,
    2,
  );
}

/** Human-readable profile card for writing / RP generator fields. */
export function toProfileCard(recipe: MerakiRecipe): string {
  const lines = [
    "BREWSENSE · MERAKI COFFEESENSE PROFILE",
    "Unofficial community export — not endorsed by Meraki",
    "",
    `Bean: ${recipe.beanLabel}`,
    `Drink: ${recipe.drink}`,
    `Roast: ${recipe.roastLevel}`,
    `Notes: ${recipe.tastingNotes}`,
    "",
    `DOSE_G=${recipe.doseGrams}`,
    `GRIND=${recipe.grindSize}`,
    `BREW_TEMP_C=${recipe.brewTempC}`,
    `YIELD_G=${recipe.yieldGrams}`,
    `RATIO=1:${recipe.ratio.toFixed(1)}`,
    `TIME_S=${recipe.targetTimeSecMin}-${recipe.targetTimeSecMax}`,
    `PREINFUSION=${recipe.preInfusion ? 1 : 0}`,
    `PREINFUSION_BAR=${recipe.preInfusionBar}`,
    `PREINFUSION_SEC=${recipe.preInfusionSec}`,
    `GROUP_HEAD_C=${recipe.groupHeadTempC}`,
  ];
  if (recipe.milkTempC != null) {
    lines.push(
      `MILK_TEMP_C=${recipe.milkTempC}`,
      `STEAM=${recipe.steamLevel}`,
      `MILK_G=${recipe.milkGrams}`,
    );
  }
  if (recipe.hotWaterGrams != null) {
    lines.push(`HOT_WATER_G=${recipe.hotWaterGrams}`);
  }
  lines.push(
    "",
    "ANDROID WRITE:",
    "1. Install MIFARE Classic Tool (FOSS)",
    "2. Open the .mct dump → Write Tag → Write Dump",
    "3. Leave Sector 0 UNCHECKED",
    "4. Hold phone on blank MIFARE Classic 1K tag",
    "5. Tap written tag on Meraki CoffeeSense pad",
    "",
  );
  return lines.join("\n");
}

function padBlock(hexOrAscii: string): string {
  // MCT data blocks are 16 bytes → 32 hex chars
  const bytes: number[] = [];
  for (let i = 0; i < hexOrAscii.length && bytes.length < 16; i++) {
    bytes.push(hexOrAscii.charCodeAt(i) & 0xff);
  }
  while (bytes.length < 16) bytes.push(0);
  return bytes.map((b) => b.toString(16).padStart(2, "0").toUpperCase()).join("");
}

/**
 * MCT dump skeleton. Sector 0 omitted from write checklist (manufacturer).
 * Sector 1 stores a Brewsense ASCII marker + key dose/grind/temp/yield packed
 * as readable hex so the Android write path is exercisable. For verified
 * Meraki CoffeeSense UI loading, generate a community-validated dump via
 * Rotary Pumpers Tag Generator using the same field values.
 */
export function toMctDump(recipe: MerakiRecipe): string {
  const uid = "DEADBEEF"; // placeholder; real UID comes from the physical tag
  const trailer =
    "FFFFFFFFFFFFFF078069FFFFFFFFFFFF"; /* default keys / access — write carefully */

  const s1b0 = padBlock("BREWSENSE/v1");
  const s1b1 = padBlock(
    `D${recipe.doseGrams.toFixed(1)}G${recipe.grindSize}T${recipe.brewTempC}`,
  );
  const s1b2 = padBlock(
    `Y${recipe.yieldGrams.toFixed(1)}R${recipe.ratio.toFixed(1)}`,
  );

  const s2b0 = padBlock(recipe.beanLabel.slice(0, 16));
  const s2b1 = padBlock(recipe.roastLevel.slice(0, 16));
  const s2b2 = padBlock(recipe.drink.slice(0, 16));

  const lines = [
    "# Brewsense unofficial MCT dump",
    "# NOT a verified Meraki CoffeeSense binary — use for Android write practice",
    "# and field handoff. Leave Sector 0 unchecked when writing.",
    `# dose=${recipe.doseGrams}g grind=${recipe.grindSize} temp=${recipe.brewTempC}C yield=${recipe.yieldGrams}g`,
    `+Sector: 0`,
    `${uid}000000000000000000000000`,
    "00000000000000000000000000000000",
    "00000000000000000000000000000000",
    trailer,
    `+Sector: 1`,
    s1b0,
    s1b1,
    s1b2,
    trailer,
    `+Sector: 2`,
    s2b0,
    s2b1,
    s2b2,
    trailer,
  ];

  // Fill remaining sectors empty so MCT sees a full 1K dump
  for (let s = 3; s < 16; s++) {
    lines.push(`+Sector: ${s}`);
    lines.push("00000000000000000000000000000000");
    lines.push("00000000000000000000000000000000");
    lines.push("00000000000000000000000000000000");
    lines.push(trailer);
  }
  return lines.join("\n") + "\n";
}

export function downloadText(filename: string, content: string, mime = "text/plain") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
