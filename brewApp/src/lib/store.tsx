import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import * as db from "./db";
import { suggestRecipe } from "./recipeEngine";
import type {
  CatalogCoffee,
  DrinkKind,
  MerakiRecipe,
  PersonalBean,
  TabId,
} from "./types";

interface Store {
  tab: TabId;
  setTab: (t: TabId) => void;
  coffees: CatalogCoffee[];
  catalogReady: boolean;
  beans: PersonalBean[];
  recipes: MerakiRecipe[];
  refreshLibrary: () => Promise<void>;
  activeCatalogId: string | null;
  activePersonalId: string | null;
  setActiveCatalog: (id: string | null) => void;
  setActivePersonal: (id: string | null) => void;
  activeCoffee: CatalogCoffee | null;
  activePersonal: PersonalBean | null;
  activeDrink: DrinkKind;
  setActiveDrink: (d: DrinkKind) => void;
  draft: MerakiRecipe;
  setDraft: (r: MerakiRecipe) => void;
  regenerateDraft: () => void;
  saveDialIn: () => Promise<void>;
  demoOpen: boolean;
  setDemoOpen: (v: boolean) => void;
  tagRecipe: MerakiRecipe | null;
  openTagWriter: (recipe?: MerakiRecipe) => void;
  beanQuery: string;
  setBeanQuery: (q: string) => void;
  filteredCoffees: CatalogCoffee[];
  selectedBeanId: string | null;
  setSelectedBeanId: (id: string | null) => void;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [tab, setTab] = useState<TabId>("brew");
  const [coffees, setCoffees] = useState<CatalogCoffee[]>([]);
  const [catalogReady, setCatalogReady] = useState(false);
  const [beans, setBeans] = useState<PersonalBean[]>([]);
  const [recipes, setRecipes] = useState<MerakiRecipe[]>([]);
  const [activeCatalogId, setActiveCatalogId] = useState<string | null>(null);
  const [activePersonalId, setActivePersonalId] = useState<string | null>(null);
  const [activeDrink, setActiveDrink] = useState<DrinkKind>("espresso");
  const [draft, setDraft] = useState<MerakiRecipe>(() =>
    suggestRecipe("espresso", null, null),
  );
  const [demoOpen, setDemoOpen] = useState(false);
  const [tagRecipe, setTagRecipe] = useState<MerakiRecipe | null>(null);
  const [beanQuery, setBeanQuery] = useState("");
  const [selectedBeanId, setSelectedBeanId] = useState<string | null>(null);

  const refreshLibrary = useCallback(async () => {
    const [b, r] = await Promise.all([db.listBeans(), db.listRecipes()]);
    setBeans(b);
    setRecipes(r);
  }, []);

  useEffect(() => {
    void refreshLibrary();
  }, [refreshLibrary]);

  useEffect(() => {
    void fetch(`${import.meta.env.BASE_URL}data/coffees.json`)
      .then((r) => r.json())
      .then((data: CatalogCoffee[]) => {
        setCoffees(data);
        setActiveCatalogId((id) => id ?? data[0]?.id ?? null);
        setCatalogReady(true);
      })
      .catch(() => setCatalogReady(true));
  }, []);

  const activeCoffee =
    coffees.find((c) => c.id === activeCatalogId) ?? null;
  const activePersonal =
    beans.find((b) => b.id === activePersonalId) ?? null;

  const regenerateDraft = useCallback(() => {
    setDraft(
      suggestRecipe(
        activeDrink,
        activePersonal ? null : activeCoffee,
        activePersonal,
      ),
    );
  }, [activeDrink, activeCoffee, activePersonal]);

  useEffect(() => {
    regenerateDraft();
  }, [regenerateDraft]);

  const saveDialIn = useCallback(async () => {
    const saved = {
      ...draft,
      id: `saved-${Date.now()}`,
      savedAt: new Date().toISOString(),
    };
    await db.saveRecipe(saved);
    await refreshLibrary();
  }, [draft, refreshLibrary]);

  const openTagWriter = useCallback(
    (recipe?: MerakiRecipe) => {
      setTagRecipe(recipe ?? draft);
      setTab("tag");
    },
    [draft],
  );

  const filteredCoffees = useMemo(() => {
    const q = beanQuery.trim().toLowerCase();
    if (!q) return coffees.slice(0, 80);
    return coffees
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.country.toLowerCase().includes(q) ||
          c.region.toLowerCase().includes(q) ||
          c.process.toLowerCase().includes(q) ||
          c.variety.toLowerCase().includes(q),
      )
      .slice(0, 100);
  }, [beanQuery, coffees]);

  const value: Store = {
    tab,
    setTab,
    coffees,
    catalogReady,
    beans,
    recipes,
    refreshLibrary,
    activeCatalogId,
    activePersonalId,
    setActiveCatalog: (id) => {
      setActiveCatalogId(id);
      if (id) setActivePersonalId(null);
    },
    setActivePersonal: (id) => {
      setActivePersonalId(id);
      if (id) setActiveCatalogId(null);
    },
    activeCoffee,
    activePersonal,
    activeDrink,
    setActiveDrink,
    draft,
    setDraft,
    regenerateDraft,
    saveDialIn,
    demoOpen,
    setDemoOpen,
    tagRecipe,
    openTagWriter,
    beanQuery,
    setBeanQuery,
    filteredCoffees,
    selectedBeanId,
    setSelectedBeanId,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useStore outside provider");
  return ctx;
}
