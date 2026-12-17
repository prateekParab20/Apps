import { useEffect, useMemo, useRef, useState } from "react";
import {
  searchOpenFoodFacts,
  type CaffeineFilter,
} from "../lib/offSearch";
import { useStore } from "../lib/store";
import type { CatalogCoffee } from "../lib/types";

function BeanDetail({
  coffee,
  onBack,
  onUse,
}: {
  coffee: CatalogCoffee;
  onBack: () => void;
  onUse: () => void;
}) {
  const scores: [string, number | null][] = [
    ["Aroma", coffee.aroma],
    ["Flavor", coffee.flavor],
    ["Aftertaste", coffee.aftertaste],
    ["Acidity", coffee.acidity],
    ["Body", coffee.body],
    ["Balance", coffee.balance],
  ];
  const sourceLabel =
    coffee.source === "off"
      ? "Open Food Facts"
      : coffee.source === "cqi"
        ? "CQI catalog"
        : "Your library";

  return (
    <div>
      <button type="button" className="back" onClick={onBack}>
        ← Beans
      </button>
      <p className="eyebrow">{sourceLabel}</p>
      <h1 className="brand" style={{ fontSize: "1.55rem" }}>
        {coffee.name}
      </h1>
      <p className="lede">
        {coffee.brand ? `${coffee.brand} · ` : ""}
        {coffee.country || "—"}
        {coffee.region && coffee.region !== coffee.brand
          ? ` · ${coffee.region}`
          : ""}
        {coffee.variety ? ` · ${coffee.variety}` : ""}
      </p>
      <p className="muted" style={{ marginTop: 8 }}>
        {coffee.caffeine === "decaf"
          ? "Decaf"
          : coffee.caffeine === "caf"
            ? "Caffeinated"
            : "Caffeine unknown"}
        {coffee.process ? ` · ${coffee.process}` : ""}
        {coffee.barcode ? ` · ${coffee.barcode}` : ""}
      </p>
      {coffee.totalCupPoints > 0 && (
        <>
          <div className="li-score" style={{ marginTop: 12, fontSize: "1.4rem" }}>
            {coffee.totalCupPoints.toFixed(2)}
            <span className="unit" style={{ marginLeft: 6 }}>
              cup points
            </span>
          </div>
          <div className="score-bars">
            {scores.map(([label, v]) => (
              <div className="bar-row" key={label}>
                <span>{label}</span>
                <div className="bar-track">
                  <div
                    className="bar-fill"
                    style={{ width: `${((v ?? 0) / 10) * 100}%` }}
                  />
                </div>
                <span>{v?.toFixed(2) ?? "—"}</span>
              </div>
            ))}
          </div>
        </>
      )}
      <div className="btn-row">
        <button type="button" className="cta" onClick={onUse}>
          Use as my bag
        </button>
      </div>
      <p className="muted" style={{ marginTop: 10 }}>
        Recipes stay locked to this bag until you change it — a bag usually
        lasts ~a month.
      </p>
    </div>
  );
}

export function Beans() {
  const {
    beanQuery,
    setBeanQuery,
    filteredCoffees,
    selectedBeanId,
    setSelectedBeanId,
    selectBagFromCatalog,
    setActivePersonal,
    setTab,
    coffees,
    beans,
    activePersonal,
    activeCoffee,
    caffeineFilter,
    setCaffeineFilter,
  } = useStore();

  const [liveResults, setLiveResults] = useState<CatalogCoffee[]>([]);
  const [liveStatus, setLiveStatus] = useState<"idle" | "loading" | "error">(
    "idle",
  );
  const [liveError, setLiveError] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  const selected =
    liveResults.find((c) => c.id === selectedBeanId) ??
    coffees.find((c) => c.id === selectedBeanId) ??
    filteredCoffees.find((c) => c.id === selectedBeanId) ??
    null;

  useEffect(() => {
    const q = beanQuery.trim();
    abortRef.current?.abort();
    if (q.length < 2) {
      setLiveResults([]);
      setLiveStatus("idle");
      setLiveError("");
      return;
    }
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const t = window.setTimeout(() => {
      setLiveStatus("loading");
      void searchOpenFoodFacts(q, caffeineFilter, ctrl.signal)
        .then((rows) => {
          if (ctrl.signal.aborted) return;
          setLiveResults(rows);
          setLiveStatus("idle");
          setLiveError("");
        })
        .catch((err: unknown) => {
          if (ctrl.signal.aborted) return;
          setLiveResults([]);
          setLiveStatus("error");
          setLiveError(
            err instanceof Error ? err.message : "Search failed — try again",
          );
        });
    }, 350);
    return () => {
      window.clearTimeout(t);
      ctrl.abort();
    };
  }, [beanQuery, caffeineFilter]);

  const cqiMatches = useMemo(() => {
    let rows = filteredCoffees;
    if (caffeineFilter === "decaf") {
      rows = rows.filter(
        (c) =>
          c.caffeine === "decaf" ||
          /decaf/i.test(`${c.name} ${c.process}`),
      );
    } else if (caffeineFilter === "caf") {
      rows = rows.filter(
        (c) =>
          c.caffeine !== "decaf" &&
          !/decaf/i.test(`${c.name} ${c.process}`),
      );
    }
    return rows;
  }, [filteredCoffees, caffeineFilter]);

  const activeLabel = activePersonal?.name || activeCoffee?.name || null;

  if (selected) {
    return (
      <BeanDetail
        coffee={selected}
        onBack={() => setSelectedBeanId(null)}
        onUse={() => {
          void selectBagFromCatalog(selected).then(() => {
            setSelectedBeanId(null);
            setTab("brew");
          });
        }}
      />
    );
  }

  return (
    <div>
      <p className="eyebrow">Coffee search</p>
      <h1 className="brand" style={{ fontSize: "1.6rem" }}>
        Beans
      </h1>
      <p className="lede">
        Search retail bags via{" "}
        <a
          href="https://world.openfoodfacts.org/"
          target="_blank"
          rel="noreferrer"
        >
          Open Food Facts
        </a>{" "}
        (open-source / ODbL open data — caf &amp; decaf) or the CQI specialty
        catalog. Pick a bag to lock recipes to it.
      </p>

      {activeLabel && (
        <div className="active-bag">
          <div>
            <div className="eyebrow" style={{ marginBottom: 4 }}>
              Active bag
            </div>
            <div className="li-title">{activeLabel}</div>
            <div className="li-meta">Recipes use this until you change it</div>
          </div>
        </div>
      )}

      <input
        className="search"
        style={{ marginTop: 16 }}
        placeholder="Search brand or bag… e.g. Peet’s, Pike Place, Counter Culture"
        value={beanQuery}
        onChange={(e) => setBeanQuery(e.target.value)}
      />

      <div className="seg filter-seg" role="group" aria-label="Caffeine">
        {(
          [
            ["all", "All"],
            ["caf", "Caf"],
            ["decaf", "Decaf"],
          ] as [CaffeineFilter, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={caffeineFilter === id ? "seg-btn on" : "seg-btn"}
            onClick={() => setCaffeineFilter(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {beans.length > 0 && (
        <>
          <h2 className="section-title">My bags</h2>
          <div className="list">
            {beans.map((b) => (
              <button
                key={b.id}
                type="button"
                className="list-item"
                onClick={() => {
                  setActivePersonal(b.id);
                  setTab("brew");
                }}
              >
                <div>
                  <div className="li-title">{b.name}</div>
                  <div className="li-meta">
                    {b.roaster || "Your bag"}
                    {b.caffeine === "decaf" ? " · Decaf" : ""}
                    {b.roastLevel ? ` · ${b.roastLevel}` : ""}
                    {activePersonal?.id === b.id ? " · Active" : ""}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </>
      )}

      <h2 className="section-title">
        Online
        {liveStatus === "loading" ? " · searching…" : ""}
      </h2>
      {liveError && <p className="empty">{liveError}</p>}
      {!liveError && beanQuery.trim().length < 2 && (
        <p className="muted brew-note">
          Type at least 2 characters to search Open Food Facts.
        </p>
      )}
      <div className="list">
        {liveResults.map((c) => (
          <button
            key={c.id}
            type="button"
            className="list-item"
            onClick={() => setSelectedBeanId(c.id)}
          >
            <div>
              <div className="li-title">{c.name}</div>
              <div className="li-meta">
                {c.brand || "Retail"}
                {c.caffeine === "decaf" ? " · Decaf" : " · Caf"}
                {c.country ? ` · ${c.country}` : ""}
              </div>
            </div>
            <div className="li-score" style={{ fontSize: "0.75rem" }}>
              ODbL
            </div>
          </button>
        ))}
      </div>

      <h2 className="section-title">CQI specialty</h2>
      <div className="list">
        {cqiMatches.map((c) => (
          <button
            key={c.id}
            type="button"
            className="list-item"
            onClick={() => setSelectedBeanId(c.id)}
          >
            <div>
              <div className="li-title">{c.name}</div>
              <div className="li-meta">
                {c.country}
                {c.process ? ` · ${c.process}` : ""}
              </div>
            </div>
            <div className="li-score">{c.totalCupPoints.toFixed(1)}</div>
          </button>
        ))}
      </div>
      {!cqiMatches.length &&
        !liveResults.length &&
        beanQuery.trim().length >= 2 &&
        liveStatus !== "loading" && (
          <p className="empty">
            No matches — try another brand name, or Scan / add manually in
            Library.
          </p>
        )}
    </div>
  );
}
