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

  return (
    <div>
      <button type="button" className="back" onClick={onBack}>
        ← Beans
      </button>
      <p className="eyebrow">CQI catalog</p>
      <h1 className="brand" style={{ fontSize: "1.55rem" }}>
        {coffee.name}
      </h1>
      <p className="lede">
        {coffee.country}
        {coffee.region ? ` · ${coffee.region}` : ""}
        {coffee.variety ? ` · ${coffee.variety}` : ""}
      </p>
      <p className="muted" style={{ marginTop: 8 }}>
        {coffee.process}
        {coffee.altitudeMean ? ` · ${Math.round(coffee.altitudeMean)} m` : ""}
        {coffee.harvestYear ? ` · ${coffee.harvestYear}` : ""}
      </p>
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
      <div className="btn-row">
        <button type="button" className="cta" onClick={onUse}>
          Use this coffee
        </button>
      </div>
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
    setActiveCatalog,
    setTab,
    coffees,
  } = useStore();

  const selected =
    coffees.find((c) => c.id === selectedBeanId) ??
    filteredCoffees.find((c) => c.id === selectedBeanId) ??
    null;

  if (selected) {
    return (
      <BeanDetail
        coffee={selected}
        onBack={() => setSelectedBeanId(null)}
        onUse={() => {
          setActiveCatalog(selected.id);
          setSelectedBeanId(null);
          setTab("brew");
        }}
      />
    );
  }

  return (
    <div>
      <p className="eyebrow">Coffee DB</p>
      <h1 className="brand" style={{ fontSize: "1.6rem" }}>
        Beans
      </h1>
      <p className="lede">
        Open CQI arabica catalog — pick a coffee for Meraki recipes.
      </p>
      <input
        className="search"
        style={{ marginTop: 16 }}
        placeholder="Search origin, farm, process…"
        value={beanQuery}
        onChange={(e) => setBeanQuery(e.target.value)}
      />
      <div className="list">
        {filteredCoffees.map((c) => (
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
      {!filteredCoffees.length && (
        <p className="empty">No matches — try another search.</p>
      )}
    </div>
  );
}
