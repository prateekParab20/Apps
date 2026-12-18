import { useEffect, useMemo, useRef, useState } from "react";
import {
  searchOpenFoodFacts,
  type CaffeineFilter,
} from "../lib/offSearch";
import { useStore } from "../lib/store";
import type { CatalogCoffee, PersonalBean } from "../lib/types";

type BeanSource = "mine" | "roasters" | "cupped" | "retail";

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

  return (
    <div className="beans-page">
      <button type="button" className="back" onClick={onBack}>
        ← Beans
      </button>
      <h1 className="page-title">{coffee.name}</h1>
      <p className="lede">
        {[coffee.brand, coffee.country, coffee.roastHint ? `${coffee.roastHint} roast` : ""]
          .filter(Boolean)
          .join(" · ") || "Coffee"}
      </p>
      <p className="muted" style={{ marginTop: 8 }}>
        {coffee.caffeine === "decaf"
          ? "Decaf"
          : coffee.caffeine === "caf"
            ? "Caffeinated"
            : "Caffeine unknown"}
        {coffee.process ? ` · ${coffee.process}` : ""}
      </p>
      {coffee.url && (
        <p className="muted" style={{ marginTop: 6 }}>
          <a href={coffee.url} target="_blank" rel="noreferrer">
            Roaster page
          </a>
        </p>
      )}
      {coffee.totalCupPoints > 0 && (
        <div className="glass bean-score-card">
          <div className="li-score" style={{ fontSize: "1.35rem" }}>
            {coffee.totalCupPoints.toFixed(1)}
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
                <span>{v?.toFixed(1) ?? "—"}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="btn-row">
        <button type="button" className="cta" onClick={onUse}>
          Use as my bag
        </button>
      </div>
    </div>
  );
}

function matchesCaffeine(
  caffeine: CatalogCoffee["caffeine"] | PersonalBean["caffeine"] | undefined,
  haystack: string,
  filter: CaffeineFilter,
) {
  const decaf = caffeine === "decaf" || /decaf/i.test(haystack);
  if (filter === "decaf") return decaf;
  if (filter === "caf") return !decaf;
  return true;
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
  const [source, setSource] = useState<BeanSource>("roasters");
  const pickedSource = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (pickedSource.current || !beans.length) return;
    setSource("mine");
    pickedSource.current = true;
  }, [beans.length]);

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
    return filteredCoffees.filter((c) =>
      matchesCaffeine(c.caffeine, `${c.name} ${c.process}`, caffeineFilter),
    );
  }, [filteredCoffees, caffeineFilter]);

  const specialtyMatches = useMemo(() => {
    return filteredSpecialty.filter((c) =>
      matchesCaffeine(c.caffeine, `${c.name} ${c.process}`, caffeineFilter),
    );
  }, [filteredSpecialty, caffeineFilter]);

  const myBags = useMemo(() => {
    const q = beanQuery.trim().toLowerCase();
    return beans.filter((b) => {
      if (
        !matchesCaffeine(
          b.caffeine,
          `${b.name} ${b.roaster} ${b.origin}`,
          caffeineFilter,
        )
      ) {
        return false;
      }
      if (!q) return true;
      return `${b.name} ${b.roaster} ${b.origin}`.toLowerCase().includes(q);
    });
  }, [beans, beanQuery, caffeineFilter]);

  const activeLabel = activePersonal?.name || activeCoffee?.name || null;
  const q = beanQuery.trim();
  const searching = q.length >= 2;
  const listSource: BeanSource =
    source === "mine" && !beans.length ? "roasters" : source;
  const noHits =
    searching &&
    liveStatus !== "loading" &&
    !myBags.length &&
    !specialtyMatches.length &&
    !liveResults.length &&
    !cqiMatches.length;

  const tabs: { id: BeanSource; label: string }[] = [
    ...(beans.length ? [{ id: "mine" as const, label: "Mine" }] : []),
    { id: "roasters", label: "Roasters" },
    { id: "cupped", label: "Cupped" },
    { id: "retail", label: "Retail" },
  ];

  if (selected) {
    return (
      <BeanDetail
        coffee={selected}
        onBack={() => setSelectedBeanId(null)}
        onUse={() => {
          void selectBagFromCatalog(selected).then(() => {
            setSelectedBeanId(null);
            setBeanQuery("");
            setTab("brew");
          });
        }}
      />
    );
  }

  function catalogRow(c: CatalogCoffee, meta: string, score?: string) {
    return (
      <button
        key={c.id}
        type="button"
        className="bean-row glass"
        onClick={() => setSelectedBeanId(c.id)}
      >
        <div>
          <div className="li-title">{c.name}</div>
          <div className="li-meta">{meta}</div>
        </div>
        {score ? <div className="li-score">{score}</div> : null}
      </button>
    );
  }

  return (
    <div className="beans-page">
      <h1 className="page-title">Beans</h1>
      <p className="lede">Pick a bag. Suggested dials follow it.</p>

      {activeLabel && (
        <div className="active-bag glass">
          <div className="eyebrow" style={{ marginBottom: 4 }}>
            Using now
          </div>
          <div className="li-title">{activeLabel}</div>
        </div>
      )}

      <input
        className="search glass"
        placeholder="Search a bag or roaster"
        value={beanQuery}
        onChange={(e) => setBeanQuery(e.target.value)}
      />

      <div className="beans-toolbar">
        {!searching && (
          <div className="bean-tabs glass" role="tablist" aria-label="Bean lists">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={listSource === tab.id}
                className={listSource === tab.id ? "on" : undefined}
                onClick={() => {
                  pickedSource.current = true;
                  setSource(tab.id);
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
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
      </div>

      {searching ? (
        <div className="bean-list">
          {liveStatus === "loading" && (
            <p className="muted brew-note">Searching retail bags…</p>
          )}
          {liveError && <p className="empty">{liveError}</p>}
          {myBags.map((b) => (
            <button
              key={b.id}
              type="button"
              className="bean-row glass"
              onClick={() => {
                setActivePersonal(b.id);
                setBeanQuery("");
                setTab("brew");
              }}
            >
              <div>
                <div className="li-title">{b.name}</div>
                <div className="li-meta">
                  {b.roaster || "Your bag"}
                  {b.roastLevel ? ` · ${b.roastLevel}` : ""}
                </div>
              </div>
            </button>
          ))}
          {specialtyMatches.map((c) =>
            catalogRow(
              c,
              [c.brand, c.roastHint, c.caffeine === "decaf" ? "Decaf" : null]
                .filter(Boolean)
                .join(" · "),
            ),
          )}
          {liveResults.map((c) =>
            catalogRow(
              c,
              [c.brand || "Retail", c.country].filter(Boolean).join(" · "),
            ),
          )}
          {cqiMatches.map((c) =>
            catalogRow(
              c,
              [c.country, c.process].filter(Boolean).join(" · "),
              c.totalCupPoints > 0 ? c.totalCupPoints.toFixed(1) : undefined,
            ),
          )}
          {noHits && <p className="empty">No matches for “{q}”.</p>}
        </div>
      ) : listSource === "mine" ? (
        <div className="bean-list">
          {myBags.map((b) => (
            <button
              key={b.id}
              type="button"
              className={`bean-row glass${activePersonal?.id === b.id ? " on" : ""}`}
              onClick={() => {
                setActivePersonal(b.id);
                setBeanQuery("");
                setTab("brew");
              }}
            >
              <div>
                <div className="li-title">{b.name}</div>
                <div className="li-meta">
                  {b.roaster || "Your bag"}
                  {b.roastLevel ? ` · ${b.roastLevel}` : ""}
                </div>
              </div>
            </button>
          ))}
          {!myBags.length && <p className="empty">No bags match this filter.</p>}
        </div>
      ) : listSource === "roasters" ? (
        <div className="bean-list">
          {specialtyMatches.map((c) =>
            catalogRow(
              c,
              [c.brand, c.roastHint].filter(Boolean).join(" · "),
            ),
          )}
        </div>
      ) : listSource === "cupped" ? (
        <div className="bean-list">
          {cqiMatches.map((c) =>
            catalogRow(
              c,
              [c.country, c.process].filter(Boolean).join(" · "),
              c.totalCupPoints > 0 ? c.totalCupPoints.toFixed(1) : undefined,
            ),
          )}
        </div>
      ) : (
        <p className="muted brew-note">
          Type at least 2 letters to search supermarket bags.
        </p>
      )}

      {noHits && (
        <div className="bean-add glass">
          <p className="muted">Can’t find it? Save what you typed as your bag.</p>
          <button
            type="button"
            className="cta"
            onClick={() => {
              void addBagFromQuery(q || "My coffee").then(() => setTab("brew"));
            }}
          >
            Add “{q}” as my bag
          </button>
        </div>
      )}

      <p className="beans-credit muted">
        Roasters, Open Food Facts, and CQI cup scores.
      </p>
    </div>
  );
}
