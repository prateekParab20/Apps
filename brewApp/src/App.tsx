import { lazy, Suspense, useEffect } from "react";
import { InstallPwa } from "./components/InstallPwa";
import { Nav } from "./components/Nav";
import { ThemeToggle } from "./components/ThemeToggle";
import { applyTheme, readThemeMode } from "./lib/theme";
import { StoreProvider, useStore } from "./lib/store";
import { Beans } from "./pages/Beans";
import { Brew } from "./pages/Brew";
import { DemoSend } from "./pages/DemoSend";
import { Library } from "./pages/Library";
import { Tag } from "./pages/Tag";

const Scan = lazy(() =>
  import("./pages/Scan").then((m) => ({ default: m.Scan })),
);

function Screens() {
  const { tab } = useStore();
  return (
    <>
      <header className="shell-top">
        <div className="shell-mark">Brewsense</div>
        <ThemeToggle />
      </header>
      <InstallPwa />
      <main className="main">
        {tab === "brew" && <Brew />}
        {tab === "beans" && <Beans />}
        {tab === "library" && <Library />}
        {tab === "scan" && (
          <Suspense fallback={<p className="muted">Loading scanner…</p>}>
            <Scan />
          </Suspense>
        )}
        {tab === "tag" && <Tag />}
      </main>
      <Nav />
      <DemoSend />
    </>
  );
}

export default function App() {
  useEffect(() => {
    applyTheme(readThemeMode());
  }, []);

  return (
    <StoreProvider>
      <div className="app-shell">
        <Screens />
      </div>
    </StoreProvider>
  );
}
