import {
  downloadText,
  recipeFilename,
  toMctDump,
  toOpenRecipeJson,
  toProfileCard,
} from "../lib/coffeesense/exportTag";
import { DRINK_LABELS, formatDose, formatGrams, formatPreInfusion, formatRatio } from "../lib/recipeEngine";
import { useStore } from "../lib/store";

export function Tag() {
  const { draft, tagRecipe, recipes, openTagWriter, setDemoOpen } = useStore();
  const recipe = tagRecipe ?? draft;

  return (
    <div>
      <p className="eyebrow">NFC</p>
      <h1 className="page-title">Write MIFARE tag</h1>
      <p className="lede">
        Android NFC writes a blank MIFARE Classic 1K tag; Meraki reads that tag
        on the CoffeeSense pad. Demo send is a preview only — real write is
        below.
      </p>

      <div className="section">
        <h2>Recipe on this tag</h2>
        <p className="li-title">{recipe.beanLabel}</p>
        <p className="li-meta">
          {DRINK_LABELS[recipe.drink]} · {formatDose(recipe.doseGrams)} in → {formatGrams(recipe.yieldGrams)}
          {" "}out · {recipe.brewTempC}°C · grind {recipe.grindSize} ·{" "}
          {formatRatio(recipe.ratio)}
        </p>
        {recipes.length > 0 && (
          <label className="muted" style={{ display: "grid", gap: 6, marginTop: 12 }}>
            Or pick a saved dial-in
            <select
              className="search"
              value={tagRecipe?.id ?? ""}
              onChange={(e) => {
                const r = recipes.find((x) => x.id === e.target.value);
                if (r) openTagWriter(r);
              }}
            >
              <option value="">Current brew draft</option>
              {recipes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.beanLabel} · {r.drink}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="warn">
        Unofficial / AS IS — not affiliated with Meraki. The .mct file is a
        Brewsense profile dump for the Android write workflow. For a
        community-validated CoffeeSense binary, enter the same fields in the
        Rotary Pumpers Tag Generator. Leave Sector 0 unchecked when writing.
      </div>

      <ol className="steps">
        <li>
          <span>
            Get blank <strong>MIFARE Classic 1K</strong> tags (not NTAG215) and an
            Android phone with NFC.
          </span>
        </li>
        <li>
          <span>
            Install open-source{" "}
            <a
              href="https://github.com/ikarus23/MifareClassicTool"
              target="_blank"
              rel="noreferrer"
            >
              MIFARE Classic Tool
            </a>
            .
          </span>
        </li>
        <li>
          <span>
            Download the .mct dump below → MCT → Write Tag → Write Dump →{" "}
            <strong>uncheck Sector 0</strong> → hold phone on the blank tag.
          </span>
        </li>
        <li>
          <span>
            Tap the written tag on Meraki’s CoffeeSense pad, then start grind/brew
            on the machine.
          </span>
        </li>
      </ol>

      <div className="toolbar">
        <button
          type="button"
          className="cta"
          onClick={() =>
            downloadText(
              recipeFilename(recipe, "mct"),
              toMctDump(recipe),
              "text/plain",
            )
          }
        >
          Download .mct dump
        </button>
        <div className="btn-row cols-2" style={{ marginTop: 0 }}>
          <button
            type="button"
            className="cta secondary"
            onClick={() => setDemoOpen(true)}
          >
            Demo send
          </button>
          <button
            type="button"
            className="cta ghost"
            onClick={() =>
              downloadText(
                recipeFilename(recipe, "json"),
                toOpenRecipeJson(recipe),
                "application/json",
              )
            }
          >
            JSON
          </button>
          <button
            type="button"
            className="cta ghost"
            onClick={() =>
              downloadText(recipeFilename(recipe, "txt"), toProfileCard(recipe))
            }
          >
            Profile card
          </button>
        </div>
      </div>

      <div className="section">
        <h2>After the tap</h2>
        <div className="advanced">
          <div className="row">
            <span>Dose</span>
            <strong>{formatDose(recipe.doseGrams)}</strong>
          </div>
          <div className="row">
            <span>Grind</span>
            <strong>{recipe.grindSize}</strong>
          </div>
          <div className="row">
            <span>Brew temp</span>
            <strong>{recipe.brewTempC} °C</strong>
          </div>
          <div className="row">
            <span>Brew size</span>
            <strong>{formatGrams(recipe.yieldGrams)}</strong>
          </div>
          {recipe.milkTempC != null && (
            <div className="row">
              <span>Milk / steam</span>
              <strong>
                {recipe.milkTempC}°C · {recipe.steamLevel}
              </strong>
            </div>
          )}
          <div className="row">
            <span>Pre-infusion</span>
            <strong>{formatPreInfusion(recipe)}</strong>
          </div>
        </div>
        <p className="muted" style={{ marginTop: 12 }}>
          Milk, steam, and pre-infusion are checklist items on Meraki after the
          CoffeeSense load — set them on the machine if the tag payload only
          carries the shot fields.
        </p>
      </div>
    </div>
  );
}
