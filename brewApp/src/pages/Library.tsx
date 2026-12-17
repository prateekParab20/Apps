import { useState } from "react";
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
  } = useStore();
  const [adding, setAdding] = useState(false);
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
      <p className="lede">Personal beans and saved dial-ins.</p>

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
        <div className="list">
          {beans.map((b) => (
            <div key={b.id} className="list-item" style={{ display: "block" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                <div>
                  <div className="li-title">{b.name}</div>
                  <div className="li-meta">
                    {[b.roaster, b.origin, b.roastLevel].filter(Boolean).join(" · ")}
                  </div>
                </div>
              </div>
              <div className="btn-row" style={{ marginTop: 10, gridTemplateColumns: "1fr 1fr" }}>
                <button
                  type="button"
                  className="cta ghost"
                  onClick={() => {
                    setActivePersonal(b.id);
                    setTab("brew");
                  }}
                >
                  Use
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
          ))}
        </div>
      </div>

      <div className="section">
        <h2>Saved dial-ins</h2>
        {!recipes.length && <p className="empty">Save a recipe from Brew to see it here.</p>}
        <div className="list">
          {recipes.map((r) => (
            <div key={r.id} className="list-item" style={{ display: "block" }}>
              <div className="li-title">{r.beanLabel}</div>
              <div className="li-meta">
                {r.drink} · {r.doseGrams}g → {r.yieldGrams}g · {r.brewTempC}°C · grind{" "}
                {r.grindSize}
              </div>
              <div className="btn-row" style={{ marginTop: 10 }}>
                <button
                  type="button"
                  className="cta secondary"
                  onClick={() => openTagWriter(r)}
                >
                  Write MIFARE tag
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
