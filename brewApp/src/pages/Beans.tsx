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
      : coffee.source === "specialty"
        ? "Specialty catalog"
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
        {coffee.roastHint ? ` · ${coffee.roastHint} roast` : ""}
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
      {coffee.url && (
        <p className="muted" style={{ marginTop: 6 }}>
          <a href={coffee.url} target="_blank" rel="noreferrer">
            Roaster page
          </a>
        </p>
      )}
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
    filteredSpecialty,
    selectedBeanId,
    setSelectedBeanId,
    selectBagFromCatalog,
    setActivePersonal,
    setTab,
    coffees,
    specialty,
    beans,
    activePersonal,
    activeCoffee,
    caffeineFilter,
    setCaffeineFilter,
    addBagFromQuery,
  } = useStore();

  const [liveResults, setLiveResults] = useState<CatalogCoffee[]>([]);
  const [liveStatus, setLiveStatus] = useState<"idle" | "loading" | "error">(
    "idle",
  );
  const [liveError, setLiveError] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  const selected =
    filteredSpecialty.find((c) => c.id === selectedBeanId) ??
    specialty.find((c) => c.id === selectedBeanId) ??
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

  const specialtyMatches = useMemo(() => {
    let rows = filteredSpecialty;
    if (caffeineFilter === "decaf") {
      rows = rows.filter((c) => c.caffeine === "decaf");
    } else if (caffeineFilter === "caf") {
      rows = rows.filter((c) => c.caffeine !== "decaf");
    }
    return rows;
  }, [filteredSpecialty, caffeineFilter]);

  const activeLabel = activePersonal?.name || activeCoffee?.name || null;
  const q = beanQuery.trim();
  const noHits =
    q.length >= 2 &&
    liveStatus !== "loading" &&
    !specialtyMatches.length &&
    !liveResults.length &&
    !cqiMatches.length;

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
        Specialty roasters (Counter Culture &amp; more),{" "}
        <a
          href="https://world.openfoodfacts.org/"
          target="_blank"
          rel="noreferrer"
        >
          Open Food Facts
        </a>{" "}
        (ODbL), and CQI. Try “Forty-Six” or “Counter Culture”.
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
        placeholder="Search… e.g. Forty-Six, Counter Culture, Pike Place"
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

      <h2 className="section-title">Specialty roasters</h2>
      {!q && (
        <p className="muted brew-note">
          Includes Counter Culture Forty-Six and other year-round bags.
        </p>
      )}
      <div className="list">
        {specialtyMatches.map((c) => (
          <button
            key={c.id}
            type="button"
            className="list-item"
            onClick={() => setSelectedBeanId(c.id)}
          >
            <div>
              <div className="li-title">{c.name}</div>
              <div className="li-meta">
                {c.brand}
                {c.roastHint ? ` · ${c.roastHint}` : ""}
                {c.caffeine === "decaf" ? " · Decaf" : " · Caf"}
              </div>
            </div>
            <div className="li-score" style={{ fontSize: "0.75rem" }}>
              SPEC
            </div>
          </button>
        ))}
      </div>

      <h2 className="section-title">
        Open Food Facts
        {liveStatus === "loading" ? " · searching…" : ""}
      </h2>
      {liveError && <p className="empty">{liveError}</p>}
      {!liveError && q.length < 2 && (
        <p className="muted brew-note">
          Type at least 2 characters for supermarket / retail bags.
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

      {(noHits || q.length >= 2) && (
        <div className="section" style={{ marginTop: 18 }}>
          <h2 className="section-title" style={{ marginTop: 0 }}>
            Can’t find it?
          </h2>
          <p className="muted brew-note">
            Specialty bags aren’t always in Open Food Facts. Add what you typed
            as your bag — recipes will lock to it.
          </p>
          <button
            type="button"
            className="cta"
            style={{ marginTop: 10 }}
            onClick={() => {
              void addBagFromQuery(q || "My coffee").then(() => setTab("brew"));
            }}
          >
            {q ? `Add “${q}” as my bag` : "Add a bag manually"}
          </button>
        </div>
      )}
    </div>
  );
}
