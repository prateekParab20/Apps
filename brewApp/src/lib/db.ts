import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { MerakiRecipe, PersonalBean, RecipeRating } from "./types";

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
  ratings: {
    key: string;
    value: RecipeRating;
    indexes: { "by-created": string; "by-recipe": string };
  };
  prefs: {
    key: string;
    value: { key: string; value: string };
  };
}

let dbPromise: Promise<IDBPDatabase<BrewsenseDB>> | null = null;

function getDb() {
  dbPromise ??= openDB<BrewsenseDB>("brewsense-v1", 2, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        const beans = db.createObjectStore("beans", { keyPath: "id" });
        beans.createIndex("by-updated", "updatedAt");
        const recipes = db.createObjectStore("recipes", { keyPath: "id" });
        recipes.createIndex("by-saved", "savedAt");
        db.createObjectStore("prefs", { keyPath: "key" });
      }
      if (oldVersion < 2 && !db.objectStoreNames.contains("ratings")) {
        const ratings = db.createObjectStore("ratings", { keyPath: "id" });
        ratings.createIndex("by-created", "createdAt");
        ratings.createIndex("by-recipe", "recipeId");
      }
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

export async function listRatings(): Promise<RecipeRating[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex("ratings", "by-created");
  return all.reverse();
}

export async function saveRating(rating: RecipeRating): Promise<void> {
  const db = await getDb();
  await db.put("ratings", rating);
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
  const [beans, recipes, ratings] = await Promise.all([
    listBeans(),
    listRecipes(),
    listRatings(),
  ]);
  return JSON.stringify(
    {
      version: 2,
      exportedAt: new Date().toISOString(),
      beans,
      recipes,
      ratings,
    },
    null,
    2,
  );
}

export async function importBackup(json: string): Promise<void> {
  const data = JSON.parse(json) as {
    beans?: PersonalBean[];
    recipes?: MerakiRecipe[];
    ratings?: RecipeRating[];
  };
  const db = await getDb();
  const stores: Array<"beans" | "recipes" | "ratings"> = [
    "beans",
    "recipes",
    "ratings",
  ];
  const tx = db.transaction(stores, "readwrite");
  for (const bean of data.beans ?? []) await tx.objectStore("beans").put(bean);
  for (const recipe of data.recipes ?? [])
    await tx.objectStore("recipes").put(recipe);
  for (const rating of data.ratings ?? [])
    await tx.objectStore("ratings").put(rating);
  await tx.done;
}
