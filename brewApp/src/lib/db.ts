import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { MerakiRecipe, PersonalBean } from "./types";

interface BrewsenseDB extends DBSchema {
  beans: {
    key: string;
    value: PersonalBean;
    indexes: { "by-updated": string };
  };
  recipes: {
    key: string;
    value: MerakiRecipe;
    indexes: { "by-saved": string };
  };
  prefs: {
    key: string;
    value: { key: string; value: string };
  };
}

let dbPromise: Promise<IDBPDatabase<BrewsenseDB>> | null = null;

function getDb() {
  dbPromise ??= openDB<BrewsenseDB>("brewsense-v1", 1, {
    upgrade(db) {
      const beans = db.createObjectStore("beans", { keyPath: "id" });
      beans.createIndex("by-updated", "updatedAt");
      const recipes = db.createObjectStore("recipes", { keyPath: "id" });
      recipes.createIndex("by-saved", "savedAt");
      db.createObjectStore("prefs", { keyPath: "key" });
    },
  });
  return dbPromise;
}

export async function listBeans(): Promise<PersonalBean[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex("beans", "by-updated");
  return all.reverse();
}

export async function saveBean(bean: PersonalBean): Promise<void> {
  const db = await getDb();
  await db.put("beans", bean);
}

export async function deleteBean(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("beans", id);
}

export async function getBean(id: string): Promise<PersonalBean | undefined> {
  const db = await getDb();
  return db.get("beans", id);
}

export async function listRecipes(): Promise<MerakiRecipe[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex("recipes", "by-saved");
  return all.reverse();
}

export async function saveRecipe(recipe: MerakiRecipe): Promise<void> {
  const db = await getDb();
  await db.put("recipes", {
    ...recipe,
    savedAt: recipe.savedAt ?? new Date().toISOString(),
  });
}

export async function getPref(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.get("prefs", key);
  return row?.value ?? null;
}

export async function setPref(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.put("prefs", { key, value });
}

export async function exportBackup(): Promise<string> {
  const [beans, recipes] = await Promise.all([listBeans(), listRecipes()]);
  return JSON.stringify(
    { version: 1, exportedAt: new Date().toISOString(), beans, recipes },
    null,
    2,
  );
}

export async function importBackup(json: string): Promise<void> {
  const data = JSON.parse(json) as {
    beans?: PersonalBean[];
    recipes?: MerakiRecipe[];
  };
  const db = await getDb();
  const tx = db.transaction(["beans", "recipes"], "readwrite");
  for (const bean of data.beans ?? []) await tx.objectStore("beans").put(bean);
  for (const recipe of data.recipes ?? [])
    await tx.objectStore("recipes").put(recipe);
  await tx.done;
}
