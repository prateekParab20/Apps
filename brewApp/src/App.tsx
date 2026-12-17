import { lazy, Suspense } from "react";
import { Nav } from "./components/Nav";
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
  return (
    <StoreProvider>
      <div className="app-shell">
        <Screens />
      </div>
    </StoreProvider>
  );
}
