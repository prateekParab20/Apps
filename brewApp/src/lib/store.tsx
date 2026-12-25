import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import * as db from "./db";
import {
  applyDialModel,
  averageStars,
  buildSuggestedRecipe,
  relevantRatings,
  usedDialFromRecipe,
} from "./dialModel";
import type { CaffeineFilter } from "./offSearch";
import {
  adaptRecipeForBean,
  beanDialHints,
  inferRoastFromScores,
  roastAffinity,
  roundDose,
  suggestRecipe,
} from "./recipeEngine";
import { STARTER_RECIPES } from "./starters";
import { parseTabHash, scrollMainToTop, tabUrl } from "./tabHistory";
import type {
  CatalogCoffee,
  DrinkKind,
  MerakiRecipe,
  PersonalBean,
  RecipeRating,
  RoastLevel,
  TabId,
  TasteTag,
  UsedDial,
} from "./types";

const ALL_DRINKS: DrinkKind[] = [
  "espresso",
  "latte",
  "cappuccino",
  "flat_white",
  "americano",
];

const PREF_ACTIVE_BAG = "activePersonalId";
const PREF_USED_DIALS = "usedDials";

function usedDialKey(bagId: string | null, drink: DrinkKind) {
  return `${bagId || "none"}|${drink}`;
}

interface Store {
  tab: TabId;
  setTab: (t: TabId) => void;
  coffees: CatalogCoffee[];
  specialty: CatalogCoffee[];
  catalogReady: boolean;
  beans: PersonalBean[];
  recipes: MerakiRecipe[];
  ratings: RecipeRating[];
  refreshLibrary: () => Promise<void>;
  activeCatalogId: string | null;
  activePersonalId: string | null;
  setActiveCatalog: (id: string | null) => void;
  setActivePersonal: (id: string | null) => void;
  selectBagFromCatalog: (coffee: CatalogCoffee) => Promise<PersonalBean>;
  activeCoffee: CatalogCoffee | null;
  activePersonal: PersonalBean | null;
  activeDrink: DrinkKind;
  setActiveDrink: (d: DrinkKind) => void;
  draft: MerakiRecipe;
  setDraft: (r: MerakiRecipe) => void;
  draftEdited: boolean;
  updateDraftDial: (recipe: MerakiRecipe) => void;
  restoreSuggestedDial: () => void;
  regenerateDraft: () => void;
  applyStarter: (recipe: MerakiRecipe) => void;
  tweakWithModel: () => void;
  dialRationale: string[];
  rateDraft: (stars: number, tags: TasteTag[], note?: string) => Promise<void>;
  starterCards: MerakiRecipe[];
  saveDialIn: (recipe?: MerakiRecipe) => Promise<void>;
  loadSavedRecipe: (recipe: MerakiRecipe) => void;
  demoOpen: boolean;
  setDemoOpen: (v: boolean) => void;
  tagRecipe: MerakiRecipe | null;
  openTagWriter: (recipe?: MerakiRecipe) => void;
  beanQuery: string;
  setBeanQuery: (q: string) => void;
  caffeineFilter: CaffeineFilter;
  setCaffeineFilter: (f: CaffeineFilter) => void;
  filteredCoffees: CatalogCoffee[];
  filteredSpecialty: CatalogCoffee[];
  selectedBeanId: string | null;
  setSelectedBeanId: (id: string | null) => void;
  addBagFromQuery: (name?: string) => Promise<PersonalBean>;
}

const Ctx = createContext<Store | null>(null);

function roastFromCoffee(coffee: CatalogCoffee): RoastLevel {
  if (coffee.roastHint) return coffee.roastHint;
  if (coffee.caffeine === "decaf" || /decaf/i.test(coffee.process)) {
    return "medium";
  }
  const acidity = coffee.acidity ?? 7.5;
  const body = coffee.body ?? 7.5;
  if (acidity >= 8.3 && body <= 8.0) return "light";
  if (body >= 8.3 && acidity <= 7.8) return "dark";
  if (body >= 8.0) return "medium-dark";
  return "medium";
}

function specialtyMatches(c: CatalogCoffee, q: string): boolean {
  if (!q) return true;
  const hay = [
    c.name,
    c.brand,
    c.country,
    c.region,
    c.process,
    ...(c.aliases ?? []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  const tokens = q.toLowerCase().split(/\s+/).filter(Boolean);
  return tokens.every((t) => hay.includes(t));
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [tab, setTabState] = useState<TabId>(
    () => (typeof window !== "undefined" && parseTabHash()) || "brew",
  );
  const [coffees, setCoffees] = useState<CatalogCoffee[]>([]);
  const [specialty, setSpecialty] = useState<CatalogCoffee[]>([]);
  const [catalogReady, setCatalogReady] = useState(false);
  const [beans, setBeans] = useState<PersonalBean[]>([]);
  const [recipes, setRecipes] = useState<MerakiRecipe[]>([]);
  const [ratings, setRatings] = useState<RecipeRating[]>([]);
  const [activeCatalogId, setActiveCatalogId] = useState<string | null>(null);
  const [activePersonalId, setActivePersonalId] = useState<string | null>(null);
  const [activeDrink, setActiveDrink] = useState<DrinkKind>("espresso");
  const [draft, setDraft] = useState<MerakiRecipe>(() =>
    suggestRecipe("espresso", null, null),
  );
  const [dialRationale, setDialRationale] = useState<string[]>([]);
  const [demoOpen, setDemoOpen] = useState(false);
  const [tagRecipe, setTagRecipe] = useState<MerakiRecipe | null>(null);
  const [beanQuery, setBeanQuery] = useState("");
  const [caffeineFilter, setCaffeineFilter] =
    useState<CaffeineFilter>("all");
  const [selectedBeanId, setSelectedBeanId] = useState<string | null>(null);
  const [lockAutoSuggest, setLockAutoSuggest] = useState(false);
  const [draftEdited, setDraftEdited] = useState(false);
  const [usedDials, setUsedDials] = useState<Record<string, UsedDial>>({});
  const usedDialsRef = useRef(usedDials);
  usedDialsRef.current = usedDials;
  const ratingsRef = useRef(ratings);
  ratingsRef.current = ratings;

  const setTab = useCallback((next: TabId) => {
    setTabState((prev) => {
      if (prev === next) return prev;
      const state = { brewsense: true as const, tab: next };
      const cur = window.history.state as { tab?: string } | null;
      if (cur?.tab !== next) {
        window.history.pushState(state, "", tabUrl(next));
      }
      queueMicrotask(scrollMainToTop);
      return next;
    });
  }, []);

  // Hash / history sync — Back walks tabs; a sentinel entry keeps the first
  // Back-from-home on Brew instead of exiting the PWA.
  useEffect(() => {
    const initial = parseTabHash() || "brew";
    setTabState(initial);
    const entry = { brewsense: true as const, tab: initial };
    window.history.replaceState(entry, "", tabUrl(initial));
    // Sentinel duplicate so one Back from the first screen stays in-app on Brew.
    window.history.pushState(
      { brewsense: true, tab: initial, sentinel: true },
      "",
      tabUrl(initial),
    );

    const onPop = (event: PopStateEvent) => {
      const state =
        event.state && typeof event.state === "object"
          ? (event.state as { tab?: string; brewsense?: boolean })
          : null;
      const next =
        (state?.tab as TabId | undefined) || parseTabHash() || null;
      if (next && state?.brewsense) {
        setTabState(next);
        queueMicrotask(scrollMainToTop);
        return;
      }
      // Left our history stack — re-enter on Brew (main screen).
      window.history.pushState(
        { brewsense: true, tab: "brew", sentinel: true },
        "",
        tabUrl("brew"),
      );
      setTabState("brew");
      queueMicrotask(scrollMainToTop);
    };

    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const refreshLibrary = useCallback(async () => {
    const [b, r, ratingsList] = await Promise.all([
      db.listBeans(),
      db.listRecipes(),
      db.listRatings(),
    ]);
    setBeans(b);
    setRecipes(r);
    setRatings(ratingsList);
  }, []);

  useEffect(() => {
    void (async () => {
      await refreshLibrary();
      const saved = await db.getPref(PREF_ACTIVE_BAG);
      if (saved) setActivePersonalId(saved);
      const dials = await db.getPref(PREF_USED_DIALS);
      if (dials) {
        try {
          setUsedDials(JSON.parse(dials) as Record<string, UsedDial>);
        } catch {
          setUsedDials({});
        }
      }
    })();
  }, [refreshLibrary]);

  useEffect(() => {
    const base = import.meta.env.BASE_URL;
    void Promise.all([
      fetch(`${base}data/coffees.json`)
        .then((r) => r.json())
        .catch(() => [] as CatalogCoffee[]),
      fetch(`${base}data/specialty.json`)
        .then((r) => r.json())
        .catch(() => [] as CatalogCoffee[]),
    ]).then(([cqi, spec]) => {
      setCoffees(cqi as CatalogCoffee[]);
      setSpecialty(spec as CatalogCoffee[]);
      setCatalogReady(true);
    });
  }, []);

  const persistActiveBag = useCallback(async (id: string | null) => {
    if (id) await db.setPref(PREF_ACTIVE_BAG, id);
    else await db.setPref(PREF_ACTIVE_BAG, "");
  }, []);

  const activeCoffee =
    coffees.find((c) => c.id === activeCatalogId) ?? null;
  const activePersonal =
    beans.find((b) => b.id === activePersonalId) ?? null;

  const regenerateDraft = useCallback(() => {
    if (lockAutoSuggest) return;
    const base = suggestRecipe(
      activeDrink,
      activePersonal ? null : activeCoffee,
      activePersonal,
    );
    const advice = applyDialModel(
      base,
      relevantRatings(
        ratingsRef.current.filter((r) => (r.bagId ?? null) === activePersonalId),
        base,
      ),
    );
    setDraft(advice.recipe);
    const bagName =
      activePersonal?.name || activeCoffee?.name || null;
    setDialRationale(
      bagName
        ? [`Dialed for your bag: ${bagName}.`, ...advice.rationale]
        : [
            "No bag selected yet — pick one in Beans to lock recipes.",
            ...advice.rationale,
          ],
    );
  }, [activeDrink, activeCoffee, activePersonal, activePersonalId, lockAutoSuggest]);

  useEffect(() => {
    if (lockAutoSuggest) return;
    regenerateDraft();
  }, [regenerateDraft, lockAutoSuggest]);

  const selectBagFromCatalog = useCallback(
    async (coffee: CatalogCoffee) => {
      const now = new Date().toISOString();
      const existing = beans.find(
        (b) =>
          b.matchedCatalogId === coffee.id ||
          (coffee.barcode && b.barcode === coffee.barcode),
      );
      const bean: PersonalBean = existing
        ? {
            ...existing,
            name: coffee.name,
            roaster: coffee.brand || existing.roaster,
            origin: coffee.country || existing.origin,
            process: coffee.process || existing.process,
            caffeine: coffee.caffeine ?? existing.caffeine,
            barcode: coffee.barcode ?? existing.barcode,
            matchedCatalogId: coffee.id,
            updatedAt: now,
          }
        : {
            id: `bag-${Date.now()}`,
            name: coffee.name,
            roaster: coffee.brand || coffee.region || "",
            origin: coffee.country || "",
            process: coffee.process || "",
            roastLevel: roastFromCoffee(coffee),
            tastingNotes: [coffee.brand, coffee.country, coffee.process]
              .filter(Boolean)
              .join(" · "),
            openedAt: now.slice(0, 10),
            barcode: coffee.barcode,
            matchedCatalogId: coffee.id,
            caffeine: coffee.caffeine ?? "unknown",
            createdAt: now,
            updatedAt: now,
          };
      await db.saveBean(bean);
      await refreshLibrary();
      setLockAutoSuggest(false);
      setActivePersonalId(bean.id);
      setActiveCatalogId(null);
      await persistActiveBag(bean.id);
      return bean;
    },
    [beans, persistActiveBag, refreshLibrary],
  );

  const persistUsedDial = useCallback(
    async (recipe: MerakiRecipe, updatedAt: string) => {
      const key = usedDialKey(activePersonalId, recipe.drink);
      const next = {
        ...usedDialsRef.current,
        [key]: usedDialFromRecipe(recipe, updatedAt),
      };
      usedDialsRef.current = next;
      setUsedDials(next);
      await db.setPref(PREF_USED_DIALS, JSON.stringify(next));
    },
    [activePersonalId],
  );

  const updateDraftDial = useCallback(
    (recipe: MerakiRecipe) => {
      setLockAutoSuggest(true);
      setDraftEdited(true);
      setDraft({
        ...recipe,
        doseGrams: roundDose(recipe.doseGrams),
        yieldGrams: Math.round(recipe.yieldGrams),
      });
      void persistUsedDial(recipe, new Date().toISOString());
    },
    [persistUsedDial],
  );

  const applyStarter = useCallback(
    (recipe: MerakiRecipe) => {
      setLockAutoSuggest(true);
      setDraftEdited(false);
      setActiveDrink(recipe.drink);
      const starterId = recipe.starterId ?? recipe.id;
      const isSuggested = starterId.startsWith("suggested-");
      const coffee = activePersonal ? null : activeCoffee;
      // Suggested cards already include bag dials; style starters get adapted now.
      const onBag: MerakiRecipe = isSuggested
        ? { ...recipe, starterId }
        : {
            ...adaptRecipeForBean(recipe, coffee, activePersonal),
            starterId,
            beanLabel: recipe.beanLabel,
            tastingNotes: recipe.tastingNotes,
          };
      const advice = isSuggested
        ? {
            recipe: onBag,
            rationale: [
              recipe.tastingNotes ||
                "Dialed from your bag + ratings for this drink.",
            ],
          }
        : applyDialModel(
            onBag,
            relevantRatings(
              ratings.filter((r) => (r.bagId ?? null) === activePersonalId),
              onBag,
            ),
          );
      const hints = beanDialHints(coffee, activePersonal);
      setDraft({
        ...advice.recipe,
        id: `draft-${Date.now()}`,
        starterId,
        beanLabel: recipe.beanLabel,
        tastingNotes: recipe.tastingNotes,
        doseGrams: roundDose(advice.recipe.doseGrams),
        yieldGrams: Math.round(advice.recipe.yieldGrams),
      });
      setDialRationale([
        activePersonal || activeCoffee
          ? `“${recipe.beanLabel}” dialed for ${
              activePersonal?.name || activeCoffee?.name
            } — brew it, then rate.`
          : `“${recipe.beanLabel}” ready — brew it, then rate.`,
        ...hints,
        ...advice.rationale,
      ]);
    },
    [ratings, activePersonal, activeCoffee, activePersonalId],
  );

  const tweakWithModel = useCallback(() => {
    const advice = applyDialModel(
      draft,
      relevantRatings(
        ratings.filter((r) => (r.bagId ?? null) === activePersonalId),
        draft,
      ),
    );
    setDraft(advice.recipe);
    setDialRationale(advice.rationale);
  }, [draft, ratings, activePersonalId]);

  const rateDraft = useCallback(
    async (stars: number, tags: TasteTag[], note = "") => {
      const score = Math.min(5, Math.max(0.5, Math.round(stars * 2) / 2));
      const rating: RecipeRating = {
        id: `rating-${Date.now()}`,
        recipeId: draft.starterId ?? draft.id,
        starterId: draft.starterId,
        styleId: draft.suggestedStyleId ?? draft.starterId,
        stars: score,
        tags: score >= 4 ? [] : tags,
        note,
        drink: draft.drink,
        roastLevel: draft.roastLevel,
        bagId: activePersonalId,
        snapshot: {
          doseGrams: draft.doseGrams,
          grindSize: draft.grindSize,
          yieldGrams: draft.yieldGrams,
          brewTempC: draft.brewTempC,
          preInfusion: draft.preInfusion,
          preInfusionBar: draft.preInfusionBar,
          preInfusionSec: draft.preInfusionSec,
          milkGrams: draft.milkGrams,
          milkTempC: draft.milkTempC,
          steamLevel: draft.steamLevel,
          hotWaterGrams: draft.hotWaterGrams,
        },
        createdAt: new Date().toISOString(),
      };
      await db.saveRating(rating);
      await persistUsedDial(draft, rating.createdAt);
      await refreshLibrary();
      const nextRatings = await db.listRatings();
      const coffee = activePersonal ? null : activeCoffee;
      const used = usedDialFromRecipe(draft, rating.createdAt);
      const next = buildSuggestedRecipe(
        draft.drink,
        STARTER_RECIPES,
        nextRatings,
        coffee,
        activePersonal,
        used,
        null,
        activePersonalId,
      );
      setLockAutoSuggest(true);
      setDraftEdited(false);
      setActiveDrink(draft.drink);
      setDraft({
        ...next,
        id: `draft-${Date.now()}`,
        starterId: next.starterId ?? next.id,
        suggestedStyleId: next.suggestedStyleId,
        doseGrams: roundDose(next.doseGrams),
        yieldGrams: Math.round(next.yieldGrams),
      });
      setDialRationale([
        `Saved ${score}★ rating.`,
        next.tastingNotes || "Next suggestion is ready — brew it, then rate.",
      ]);
    },
    [draft, activePersonal, activeCoffee, activePersonalId, refreshLibrary, persistUsedDial],
  );

  const saveDialIn = useCallback(
    async (recipe?: MerakiRecipe) => {
      const source = recipe ?? draft;
      const saved = {
        ...source,
        doseGrams: roundDose(source.doseGrams),
        yieldGrams: Math.round(source.yieldGrams),
        id: `saved-${Date.now()}`,
        savedAt: new Date().toISOString(),
      };
      await db.saveRecipe(saved);
      await refreshLibrary();
    },
    [draft, refreshLibrary],
  );

  const loadSavedRecipe = useCallback((recipe: MerakiRecipe) => {
    setLockAutoSuggest(true);
    setActiveDrink(recipe.drink);
    setDraft({
      ...recipe,
      starterId: recipe.starterId ?? recipe.id,
      doseGrams: roundDose(recipe.doseGrams),
      yieldGrams: Math.round(recipe.yieldGrams),
    });
    setDialRationale([
      `“${recipe.beanLabel}” loaded from Library — brew it, then rate.`,
    ]);
    setTab("brew");
  }, [setTab]);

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
          c.variety.toLowerCase().includes(q) ||
          (c.brand?.toLowerCase().includes(q) ?? false),
      )
      .slice(0, 100);
  }, [beanQuery, coffees]);

  const filteredSpecialty = useMemo(() => {
    const q = beanQuery.trim().toLowerCase();
    const rows = specialty.filter((c) => specialtyMatches(c, q));
    if (!q) return rows.slice(0, 40);
    return rows.slice(0, 60);
  }, [beanQuery, specialty]);

  const addBagFromQuery = useCallback(
    async (name?: string) => {
      const label = (name ?? beanQuery).trim() || "My coffee";
      const now = new Date().toISOString();
      const bean: PersonalBean = {
        id: `bag-${Date.now()}`,
        name: label,
        roaster: "",
        origin: "",
        process: "",
        roastLevel: "medium",
        tastingNotes: "",
        openedAt: now.slice(0, 10),
        caffeine: "unknown",
        createdAt: now,
        updatedAt: now,
      };
      await db.saveBean(bean);
      await refreshLibrary();
      setLockAutoSuggest(false);
      setActivePersonalId(bean.id);
      setActiveCatalogId(null);
      await persistActiveBag(bean.id);
      return bean;
    },
    [beanQuery, persistActiveBag, refreshLibrary],
  );

  const starterCards = useMemo(() => {
    const coffee = activePersonal ? null : activeCoffee;
    const bagRoast = inferRoastFromScores(coffee, activePersonal);
    const ranked = [...STARTER_RECIPES].sort(
      (a, b) =>
        roastAffinity(b.roastLevel, bagRoast) -
        roastAffinity(a.roastLevel, bagRoast),
    );
    const staticCards = ranked.map((s) => {
      const { avg, count } = averageStars(ratings, s.starterId ?? s.id);
      const adapted =
        coffee || activePersonal
          ? adaptRecipeForBean(s, coffee, activePersonal)
          : s;
      return {
        ...adapted,
        doseGrams: roundDose(adapted.doseGrams),
        yieldGrams: Math.round(adapted.yieldGrams),
        starterId: s.starterId ?? s.id,
        beanLabel: s.beanLabel,
        tastingNotes: s.tastingNotes,
        avgRating: avg,
        ratingCount: count,
      };
    });

    // Suggested = bag dials + ratings (rebuilds when bag or ratings change).
    const bagId = activePersonal?.id ?? null;
    const bagPrefix = `${bagId || "none"}|`;
    const usedEntries = Object.entries(usedDials)
      .map(([, dial]) => dial)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const latestUsed =
      Object.entries(usedDials)
        .filter(([key]) => key.startsWith(bagPrefix))
        .map(([, dial]) => dial)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ??
      usedEntries[0];
    const suggested = ALL_DRINKS.map((d) =>
      buildSuggestedRecipe(
        d,
        STARTER_RECIPES,
        ratings,
        coffee,
        activePersonal,
        usedDials[usedDialKey(bagId, d)] ?? null,
        usedDials[usedDialKey(bagId, d)] ? null : (latestUsed?.grindSize ?? null),
        bagId,
      ),
    );
    return [...suggested, ...staticCards];
  }, [ratings, activeCoffee, activePersonal, usedDials]);

  const value: Store = {
    tab,
    setTab,
    coffees,
    specialty,
    catalogReady,
    beans,
    recipes,
    ratings,
    refreshLibrary,
    activeCatalogId,
    activePersonalId,
    setActiveCatalog: (id) => {
      setLockAutoSuggest(false);
      setActiveCatalogId(id);
      if (id) {
        setActivePersonalId(null);
        void persistActiveBag(null);
      }
    },
    setActivePersonal: (id) => {
      setLockAutoSuggest(false);
      setActivePersonalId(id);
      if (id) setActiveCatalogId(null);
      void persistActiveBag(id);
    },
    selectBagFromCatalog,
    activeCoffee,
    activePersonal,
    activeDrink,
    setActiveDrink: (d) => {
      // Don't unlock auto-suggest — Brew applies a ready recipe for the drink.
      setActiveDrink(d);
    },
    draft,
    setDraft,
    draftEdited,
    updateDraftDial,
    restoreSuggestedDial: () => {
      const key = usedDialKey(activePersonalId, activeDrink);
      const next = { ...usedDialsRef.current };
      delete next[key];
      usedDialsRef.current = next;
      setUsedDials(next);
      void db.setPref(PREF_USED_DIALS, JSON.stringify(next));
      const coffee = activePersonal ? null : activeCoffee;
      const suggested = buildSuggestedRecipe(
        activeDrink,
        STARTER_RECIPES,
        ratings,
        coffee,
        activePersonal,
        null,
        null,
        activePersonalId,
      );
      applyStarter(suggested);
    },
    regenerateDraft,
    applyStarter,
    tweakWithModel,
    dialRationale,
    rateDraft,
    starterCards,
    saveDialIn,
    loadSavedRecipe,
    demoOpen,
    setDemoOpen,
    tagRecipe,
    openTagWriter,
    beanQuery,
    setBeanQuery,
    caffeineFilter,
    setCaffeineFilter,
    filteredCoffees,
    filteredSpecialty,
    selectedBeanId,
    setSelectedBeanId,
    addBagFromQuery,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useStore outside provider");
  return ctx;
}
