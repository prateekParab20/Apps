import { useState } from "react";
import {
  DRINK_LABELS,
  formatPreInfusion,
  formatRatio,
} from "../lib/recipeEngine";
import { useStore } from "../lib/store";
import type { DrinkKind, MerakiRecipe, PreInfusionBar, TasteTag } from "../lib/types";

const DRINKS: DrinkKind[] = [
  "espresso",
  "latte",
  "cappuccino",
  "flat_white",
  "americano",
];

const TASTE_TAGS: { id: TasteTag; label: string }[] = [
  { id: "balanced", label: "Balanced" },
  { id: "sour", label: "Sour" },
  { id: "bitter", label: "Bitter" },
  { id: "weak", label: "Weak" },
  { id: "harsh", label: "Harsh" },
  { id: "sweet", label: "Sweet" },
  { id: "muted", label: "Muted" },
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

function Stars({
  value,
  onChange,
}: {
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="stars" role="group" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          className={n <= value ? "star on" : "star"}
          aria-label={`${n} stars`}
          onClick={() => onChange(n)}
        >
          ★
        </button>
      ))}
    </div>
  );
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
    starterCards,
    applyStarter,
    dialRationale,
    rateDraft,
    tweakWithModel,
    ratings,
  } = useStore();

  const [rateStars, setRateStars] = useState(0);
  const [rateTags, setRateTags] = useState<TasteTag[]>([]);
  const [rateNote, setRateNote] = useState("");
  const [rateSaved, setRateSaved] = useState(false);

  const hero = activePersonal?.name || activeCoffee?.name || "Brewsense";
  const sub = activePersonal
    ? `${activePersonal.roaster || "Your library"} · ${activePersonal.roastLevel}`
    : activeCoffee
      ? `${activeCoffee.country}${activeCoffee.region ? ` · ${activeCoffee.region}` : ""}`
      : "Pick a ready recipe below or dial in from a bean";

  function toggleTag(tag: TasteTag) {
    setRateTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  }

  async function submitRating() {
    if (rateStars < 1) return;
    await rateDraft(rateStars, rateTags, rateNote);
    setRateSaved(true);
    setRateStars(0);
    setRateTags([]);
    setRateNote("");
    window.setTimeout(() => setRateSaved(false), 2000);
  }

  return (
    <div>
      <p className="eyebrow">Brewsense</p>
      <h1 className="brand">{hero}</h1>
      <p className="lede">{sub}</p>

      <div className="section" style={{ marginTop: 22 }}>
        <h2>Ready recipes</h2>
        <p className="muted" style={{ marginTop: -6, marginBottom: 10 }}>
          Tap one to load it — rate after you brew so the dial model can tweak
          the next suggestion.
        </p>
        <div className="recipe-rail">
          {starterCards.map((r) => (
            <button
              key={r.id}
              type="button"
              className={`recipe-card${draft.starterId === r.starterId ? " active" : ""}`}
              onClick={() => applyStarter(r)}
            >
              <div className="rc-title">{r.beanLabel}</div>
              <div className="rc-meta">
                {DRINK_LABELS[r.drink]} · {r.doseGrams}g → {r.yieldGrams}g ·{" "}
                {r.brewTempC}°C
              </div>
              <div className="rc-meta">
                PI {formatPreInfusion(r)} · grind {r.grindSize}
              </div>
              <div className="rc-rating">
                {r.ratingCount
                  ? `${r.avgRating?.toFixed(1)}★ · ${r.ratingCount}`
                  : "Not rated yet"}
              </div>
            </button>
          ))}
        </div>
      </div>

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

      <div className="section">
        <h2>Pre-infusion</h2>
        <p className="muted" style={{ marginTop: -6 }}>
          Meraki: 3 or 4 bar, duration 5–15 seconds (or off).
        </p>
        <div className="advanced" style={{ marginTop: 10 }}>
          <div className="row">
            <span>Enabled</span>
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
            <span>Pressure</span>
            <div className="seg">
              {([3, 4] as PreInfusionBar[]).map((bar) => (
                <button
                  key={bar}
                  type="button"
                  className={
                    draft.preInfusionBar === bar && draft.preInfusion
                      ? "seg-btn on"
                      : "seg-btn"
                  }
                  disabled={!draft.preInfusion}
                  onClick={() => setDraft({ ...draft, preInfusionBar: bar })}
                >
                  {bar} bar
                </button>
              ))}
            </div>
          </div>
          <div className="row" style={{ flexWrap: "wrap" }}>
            <span>Duration</span>
            <div className="pi-duration">
              <input
                type="range"
                min={5}
                max={15}
                step={1}
                disabled={!draft.preInfusion}
                value={draft.preInfusionSec}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    preInfusionSec: Number(e.target.value),
                  })
                }
              />
              <strong>{draft.preInfusionSec}s</strong>
            </div>
          </div>
          <div className="row">
            <span>Group head</span>
            <strong>{draft.groupHeadTempC}°C</strong>
          </div>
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

      {dialRationale.length > 0 && (
        <div className="warn">
          <strong>Dial model</strong>
          <ul className="rationale">
            {dialRationale.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <p className="muted" style={{ marginTop: 8, marginBottom: 0 }}>
            Local open heuristic (brewsense-dial-v1) — learns from your ratings,
            no cloud AI required. {ratings.length} rating
            {ratings.length === 1 ? "" : "s"} stored.
          </p>
        </div>
      )}

      <div className="section">
        <h2>Rate this brew</h2>
        <Stars value={rateStars} onChange={setRateStars} />
        <div className="tag-row">
          {TASTE_TAGS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`drink-chip${rateTags.includes(t.id) ? " active" : ""}`}
              onClick={() => toggleTag(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <input
          className="search"
          style={{ marginTop: 10 }}
          placeholder="Optional note"
          value={rateNote}
          onChange={(e) => setRateNote(e.target.value)}
        />
        <div className="btn-row" style={{ marginTop: 10 }}>
          <button
            type="button"
            className="cta"
            disabled={rateStars < 1}
            onClick={() => void submitRating()}
          >
            {rateSaved ? "Saved — dial updated" : "Save rating & tweak"}
          </button>
          <button
            type="button"
            className="cta secondary"
            onClick={() => tweakWithModel()}
          >
            Re-run dial model
          </button>
        </div>
      </div>

      <p className="muted" style={{ marginTop: 16 }}>
        Grind is a lever recommendation — align the white indicator with the
        CoffeeSense star. Main brew pressure is fixed (~9.5 bar).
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
        <button
          type="button"
          className="cta ghost"
          onClick={() => void saveDialIn()}
        >
          Save dial-in
        </button>
      </div>
    </div>
  );
}
