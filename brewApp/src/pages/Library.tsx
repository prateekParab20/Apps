import { useState } from "react";
import { RecipeExpandCard } from "../components/RecipeExpand";
import * as db from "../lib/db";
import { useStore } from "../lib/store";
import type { PersonalBean } from "../lib/types";

export function Library() {
  const {
    beans,
    recipes,
    refreshLibrary,
    setActivePersonal,
    setTab,
    openTagWriter,
    loadSavedRecipe,
  } = useStore();
  const [adding, setAdding] = useState(false);
  const [openBeanId, setOpenBeanId] = useState<string | null>(null);
  const [openRecipeId, setOpenRecipeId] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    roaster: "",
    origin: "",
    process: "",
    roastLevel: "medium" as PersonalBean["roastLevel"],
    tastingNotes: "",
  });

  async function saveManual() {
    if (!form.name.trim()) return;
    const now = new Date().toISOString();
    const bean: PersonalBean = {
      id: `bean-${Date.now()}`,
      name: form.name.trim(),
      roaster: form.roaster.trim(),
      origin: form.origin.trim(),
      process: form.process.trim(),
      roastLevel: form.roastLevel,
      tastingNotes: form.tastingNotes.trim(),
      openedAt: now.slice(0, 10),
      createdAt: now,
      updatedAt: now,
    };
    await db.saveBean(bean);
    await refreshLibrary();
    setAdding(false);
    setForm({
      name: "",
      roaster: "",
      origin: "",
      process: "",
      roastLevel: "medium",
      tastingNotes: "",
    });
  }

  async function remove(id: string) {
    await db.deleteBean(id);
    await refreshLibrary();
  }

  async function doExport() {
    const json = await db.exportBackup();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `brewsense-backup-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function doImport(file: File) {
    const text = await file.text();
    await db.importBackup(text);
    await refreshLibrary();
  }

  return (
    <div>
      <p className="eyebrow">Yours</p>
      <h1 className="brand" style={{ fontSize: "1.6rem" }}>
        Library
      </h1>
      <p className="lede">
        Tap a bean or saved recipe to open details — then brew, rate, or write NFC.
      </p>

      <div className="btn-row" style={{ marginTop: 16 }}>
        <button type="button" className="cta" onClick={() => setAdding((v) => !v)}>
          {adding ? "Cancel" : "Add bean manually"}
        </button>
        <button type="button" className="cta secondary" onClick={() => void doExport()}>
          Export backup
        </button>
        <label className="cta ghost" style={{ cursor: "pointer" }}>
          Import backup
          <input
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void doImport(f);
            }}
          />
        </label>
      </div>

      {adding && (
        <div className="form">
          <label>
            Name
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </label>
          <label>
            Roaster
            <input
              value={form.roaster}
              onChange={(e) => setForm({ ...form, roaster: e.target.value })}
            />
          </label>
          <label>
            Origin
            <input
              value={form.origin}
              onChange={(e) => setForm({ ...form, origin: e.target.value })}
            />
          </label>
          <label>
            Process
            <input
              value={form.process}
              onChange={(e) => setForm({ ...form, process: e.target.value })}
            />
          </label>
          <label>
            Roast
            <select
              value={form.roastLevel}
              onChange={(e) =>
                setForm({
                  ...form,
                  roastLevel: e.target.value as PersonalBean["roastLevel"],
                })
              }
            >
              <option value="light">Light</option>
              <option value="medium">Medium</option>
              <option value="medium-dark">Medium-dark</option>
              <option value="dark">Dark</option>
            </select>
          </label>
          <label>
            Tasting notes
            <textarea
              value={form.tastingNotes}
              onChange={(e) =>
                setForm({ ...form, tastingNotes: e.target.value })
              }
            />
          </label>
          <button type="button" className="cta" onClick={() => void saveManual()}>
            Save bean
          </button>
        </div>
      )}

      <div className="section">
        <h2>Beans</h2>
        {!beans.length && <p className="empty">No personal beans yet — scan or add.</p>}
        <div className="list recipe-list">
          {beans.map((b) => {
            const open = openBeanId === b.id;
            return (
              <article
                key={b.id}
                className={`recipe-option recipe-expand${open ? " open" : ""}`}
              >
                <button
                  type="button"
                  className="recipe-expand-head"
                  aria-expanded={open}
                  onClick={() => setOpenBeanId(open ? null : b.id)}
                >
                  <div className="li-title">{b.name}</div>
                  <div className="li-meta">
                    {[b.roaster, b.origin, b.roastLevel].filter(Boolean).join(" · ")}
                  </div>
                  <div className="recipe-expand-hint">
                    {open ? "Tap to collapse" : "Tap for bean details"}
                    <span className="recipe-chevron" aria-hidden="true">
                      {open ? "▴" : "▾"}
                    </span>
                  </div>
                </button>
                {open && (
                  <div className="recipe-expand-body">
                    <div className="dial-grid">
                      <div className="dial-cell">
                        <span className="dial-label">Roast</span>
                        <span className="dial-value">{b.roastLevel}</span>
                      </div>
                      <div className="dial-cell">
                        <span className="dial-label">Process</span>
                        <span className="dial-value">{b.process || "—"}</span>
                      </div>
                      <div className="dial-cell">
                        <span className="dial-label">Origin</span>
                        <span className="dial-value">{b.origin || "—"}</span>
                      </div>
                      <div className="dial-cell">
                        <span className="dial-label">Caffeine</span>
                        <span className="dial-value">{b.caffeine || "unknown"}</span>
                      </div>
                    </div>
                    {b.tastingNotes && (
                      <p className="rc-meta recipe-notes">{b.tastingNotes}</p>
                    )}
                    <div className="btn-row recipe-expand-actions">
                      <button
                        type="button"
                        className="cta"
                        onClick={() => {
                          setActivePersonal(b.id);
                          setTab("brew");
                        }}
                      >
                        Use on Brew
                      </button>
                      <button
                        type="button"
                        className="cta secondary"
                        onClick={() => void remove(b.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>

      <div className="section">
        <h2>Saved dial-ins</h2>
        {!recipes.length && (
          <p className="empty">Open a recipe on Brew, then Save to Library.</p>
        )}
        <div className="list recipe-list">
          {recipes.map((r) => (
            <RecipeExpandCard
              key={r.id}
              r={r}
              expanded={openRecipeId === r.id}
              onToggle={() =>
                setOpenRecipeId((cur) => (cur === r.id ? null : r.id))
              }
              onBrew={() => loadSavedRecipe(r)}
              onTag={() => openTagWriter(r)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
