import { useCallback, useEffect, useRef, useState } from "react";
import { Dashboard, useNumbers, type Pin } from "./components/Dashboard.tsx";
import { InvestigationPage } from "./components/InvestigationPage.tsx";
import { LivePanel } from "./components/LivePanel.tsx";
import type { Workspace } from "./data/workspace.ts";
import { ExamplePage } from "./examples/ExamplePage.tsx";
import { openShop, RUNS } from "./examples/index.ts";
import { EXAMPLE_QUESTIONS, type ExampleId } from "./examples/questions.ts";
import type { Step } from "./investigate/investigation.ts";
import type { RunView } from "./investigate/view.ts";
import { runLive } from "./live/runLive.ts";

const PINS_STORAGE = "whence.pins";
interface LiveRun {
  workspace: Workspace;
  view: RunView;
  /** Changes with every run, so a new run starts on a fresh screen. */
  id: number;
}

function useRoute() {
  const [route, setRoute] = useState(location.hash);
  useEffect(() => {
    const change = () => {
      setRoute(location.hash);
      scrollTo(0, 0);
    };
    addEventListener("hashchange", change);
    return () => removeEventListener("hashchange", change);
  }, []);
  return route;
}

export function App() {
  const route = useRoute();
  const [shop, setShop] = useState<Workspace | null>(null);
  const [error, setError] = useState<string | null>(null);
  const numbers = useNumbers(shop);
  const [seen, setSeen] = useState<ReadonlySet<ExampleId>>(new Set());
  const [pins, setPins] = useState<Pin[]>(() => JSON.parse(localStorage.getItem(PINS_STORAGE) ?? "[]"));
  const [panel, setPanel] = useState<{ question: string; own: boolean } | null>(null);
  const [ownData, setOwnData] = useState<Workspace | null>(null);
  const [live, setLive] = useState<LiveRun | null>(null);
  const stopLive = useRef<AbortController | null>(null);

  useEffect(() => {
    openShop().then(setShop, (e) => setError(String(e)));
  }, []);
  useEffect(() => localStorage.setItem(PINS_STORAGE, JSON.stringify(pins)), [pins]);

  const example = EXAMPLE_QUESTIONS.find((q) => route === `#/ask/${q.id}`);
  const onLive = route === "#/live" && live !== null;

  const ask = (question: string) => {
    const known = EXAMPLE_QUESTIONS.find((q) => q.question.toLowerCase() === question.toLowerCase());
    if (known) location.hash = `#/ask/${known.id}`;
    else setPanel({ question, own: onLive && live.workspace === ownData });
  };
  const pin = ({ question, sql, chart }: Step) => setPins((all) => [...all, { question, sql, chart }]);
  const isPinned = useCallback((step: Step) => pins.some((p) => p.sql === step.sql), [pins]);

  const startLive = (apiKey: string, question: string, workspace: Workspace) => {
    stopLive.current?.abort();
    stopLive.current = new AbortController();
    const id = Date.now();
    runLive(apiKey, question, workspace, (view) => setLive({ workspace, view, id }), stopLive.current.signal);
    setPanel(null);
    location.hash = "#/live";
  };

  return (
    <>
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
          <a href="#/" className="flex items-center gap-2.5">
            <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden><path d="M0 0h12v12H0zM14 0h12v12H14zM0 14h12v12H0z" fill="#0d3b2e" /><path d="M14 14h12v12H14z" fill="#ffd84d" /></svg>
            <span className="text-xl font-bold tracking-tight">Whence</span>
            <span className="hidden text-[15px] text-soft md:inline">Sales of Larkmoor Outdoor</span>
          </a>
          <div className="flex items-center gap-4">
            <span className="hidden text-sm text-soft lg:inline">Concept demo built by Olzhas Seitzhan. The shop and its data are fictional.</span>
            <button onClick={() => setPanel({ question: "", own: true })} disabled={!shop} className="rounded-lg border border-line px-3.5 py-1.5 text-[15px] font-medium hover:bg-mist">Try your own data</button>
          </div>
        </div>
      </header>

      {error ? (
        <main className="mx-auto max-w-[1280px] px-4 py-16 sm:px-6"><p role="alert" className="text-lg text-alert">{error}</p></main>
      ) : example && shop ? (
        <ExamplePage
          key={example.id}
          run={RUNS[example.id]}
          workspace={shop}
          seen={seen.has(example.id)}
          onSeen={() => setSeen((s) => new Set(s).add(example.id))}
          onAsk={ask}
          onPin={pin}
          isPinned={isPinned}
        />
      ) : onLive ? (
        <InvestigationPage
          key={live.id}
          view={live.view}
          workspace={live.workspace}
          origin={`Live run with your key. Data: ${live.workspace.title.split(",")[0]}.`}
          controls={null}
          onAsk={ask}
          onPin={live.workspace === shop ? pin : undefined}
          isPinned={isPinned}
        />
      ) : (
        <Dashboard numbers={numbers} workspace={shop} pins={pins} onUnpin={(gone) => setPins((all) => all.filter((p) => p !== gone))} onAsk={ask} />
      )}

      <footer className="border-t border-line lg:hidden">
        <p className="px-4 py-4 text-sm text-soft sm:px-6">Concept demo built by Olzhas Seitzhan. The shop and its data are fictional.</p>
      </footer>

      {panel && shop && (
        <LivePanel shop={shop} question={panel.question} ownData={ownData} startWithOwnData={panel.own} onOwnData={setOwnData} onRun={startLive} onClose={() => setPanel(null)} />
      )}
    </>
  );
}
