import type { TabId } from "./types";

const TABS: TabId[] = ["brew", "beans", "library", "scan", "tag"];

export function parseTabHash(hash = window.location.hash): TabId | null {
  const raw = hash.replace(/^#\/?/, "").split(/[/?#]/)[0]?.toLowerCase();
  if (raw && (TABS as string[]).includes(raw)) return raw as TabId;
  return null;
}

export function tabUrl(tab: TabId) {
  return `#/${tab}`;
}

export function scrollMainToTop() {
  const main = document.querySelector(".main");
  if (main instanceof HTMLElement) main.scrollTo({ top: 0, behavior: "auto" });
  else window.scrollTo({ top: 0, behavior: "auto" });
}
