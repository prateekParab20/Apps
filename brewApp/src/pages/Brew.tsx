import { DRINK_LABELS, formatRatio } from "../lib/recipeEngine";
import { useStore } from "../lib/store";
import type { DrinkKind, MerakiRecipe } from "../lib/types";

const DRINKS: DrinkKind[] = [
  "espresso",
  "latte",
  "cappuccino",
  "flat_white",
  "americano",
];

function updateNum(
  draft: MerakiRecipe,
  key: keyof MerakiRecipe,
  value: number,
): MerakiRecipe {
  const next = { ...draft, [key]: value };
  if (key === "doseGrams" || key === "yieldGrams") {
    next.ratio =
      Math.round((next.yieldGrams / Math.max(next.doseGrams, 0.1)) * 10) / 10;
  }
  if (key === "ratio") {
    next.yieldGrams = Math.round(next.doseGrams * value * 10) / 10;
  }
  return next;
}

export function Brew() {
  const {
    activeCoffee,
    activePersonal,
    activeDrink,
    setActiveDrink,
    draft,
    setDraft,
    saveDialIn,
    setDemoOpen,
    openTagWriter,
  } = useStore();

  const hero = activePersonal?.name || activeCoffee?.name || "Brewsense";
  const sub = activePersonal
    ? `${activePersonal.roaster || "Your library"} · ${activePersonal.roastLevel}`
    : activeCoffee
      ? `${activeCoffee.country}${activeCoffee.region ? ` · ${activeCoffee.region}` : ""}`
      : "Select a coffee to dial in";

  return (
    <div>
      <p className="eyebrow">Brewsense</p>
      <h1 className="brand">{hero}</h1>
      <p className="lede">{sub}</p>
      <p className="lede" style={{ marginTop: 4 }}>
        Suggested for this coffee · full Meraki dial-in
      </p>

      <div className="drink-row">
        {DRINKS.map((d) => (
          <button
            key={d}
            type="button"
            className={`drink-chip${activeDrink === d ? " active" : ""}`}
            onClick={() => setActiveDrink(d)}
          >
            {DRINK_LABELS[d]}
          </button>
        ))}
      </div>

      <div className="instrument">
        <div className="dial">
          <label>Dose</label>
          <div>
            <input
              type="number"
              step={0.1}
              value={draft.doseGrams}
              onChange={(e) =>
                setDraft(updateNum(draft, "doseGrams", Number(e.target.value)))
              }
            />
            <span className="unit">g</span>
          </div>
        </div>
        <div className="dial">
          <label>Grind</label>
          <input
            type="number"
            step={1}
            min={8}
            max={20}
            value={draft.grindSize}
            onChange={(e) =>
              setDraft(updateNum(draft, "grindSize", Number(e.target.value)))
            }
          />
        </div>
        <div className="dial">
          <label>Brew temp</label>
          <div>
            <input
              type="number"
              step={1}
              min={88}
              max={96}
              value={draft.brewTempC}
              onChange={(e) =>
                setDraft(updateNum(draft, "brewTempC", Number(e.target.value)))
              }
            />
            <span className="unit">°C</span>
          </div>
        </div>
        <div className="dial">
          <label>Brew size</label>
          <div>
            <input
              type="number"
              step={0.1}
              value={draft.yieldGrams}
              onChange={(e) =>
                setDraft(updateNum(draft, "yieldGrams", Number(e.target.value)))
              }
            />
            <span className="unit">g</span>
          </div>
        </div>
        <div className="dial">
          <label>Ratio</label>
          <div className="value">{formatRatio(draft.ratio)}</div>
        </div>
        <div className="dial">
          <label>Shot time</label>
          <div className="value" style={{ fontSize: "1.05rem" }}>
            {draft.targetTimeSecMin}–{draft.targetTimeSecMax}
            <span className="unit">s</span>
          </div>
        </div>
      </div>

      <div className="advanced">
        <div className="row">
          <span>Pre-infusion</span>
          <button
            type="button"
            className={`toggle${draft.preInfusion ? " on" : ""}`}
            aria-pressed={draft.preInfusion}
            onClick={() =>
              setDraft({ ...draft, preInfusion: !draft.preInfusion })
            }
          />
        </div>
        <div className="row">
          <span>Group head</span>
          <strong>
            {draft.groupHeadTempC}
            °C
          </strong>
        </div>
      </div>

      {(draft.drink === "latte" ||
        draft.drink === "cappuccino" ||
        draft.drink === "flat_white") && (
        <div className="section">
          <h2>Milk & steam</h2>
          <div className="instrument">
            <div className="dial">
              <label>Milk temp</label>
              <div>
                <input
                  type="number"
                  value={draft.milkTempC ?? 58}
                  onChange={(e) =>
                    setDraft({ ...draft, milkTempC: Number(e.target.value) })
                  }
                />
                <span className="unit">°C</span>
              </div>
            </div>
            <div className="dial">
              <label>Steam</label>
              <select
                value={draft.steamLevel ?? "medium"}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    steamLevel: e.target.value as MerakiRecipe["steamLevel"],
                  })
                }
              >
                <option value="mild">Mild</option>
                <option value="medium">Medium</option>
                <option value="strong">Strong</option>
              </select>
            </div>
            <div className="dial">
              <label>Milk</label>
              <div>
                <input
                  type="number"
                  value={draft.milkGrams ?? 150}
                  onChange={(e) =>
                    setDraft({ ...draft, milkGrams: Number(e.target.value) })
                  }
                />
                <span className="unit">g</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {draft.drink === "americano" && (
        <div className="section">
          <h2>Hot water</h2>
          <div className="row">
            <span>After espresso</span>
            <strong>{draft.hotWaterGrams ?? 120} g</strong>
          </div>
        </div>
      )}

      <p className="muted" style={{ marginTop: 16 }}>
        Grind is a lever recommendation — align the white indicator with the
        CoffeeSense star on Meraki. Pump pressure is fixed (~9.5 bar).
      </p>

      <div className="btn-row">
        <button type="button" className="cta" onClick={() => setDemoOpen(true)}>
          Send to Meraki · Demo
        </button>
        <button
          type="button"
          className="cta secondary"
          onClick={() => openTagWriter(draft)}
        >
          Write to MIFARE tag →
        </button>
        <button type="button" className="cta ghost" onClick={() => void saveDialIn()}>
          Save dial-in
        </button>
      </div>
    </div>
  );
}
