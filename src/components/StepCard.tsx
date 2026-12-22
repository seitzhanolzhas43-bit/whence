import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Table, Workspace } from "../data/workspace.ts";
import { checkChart, type Step } from "../investigate/investigation.ts";
import type { Reference } from "../investigate/references.ts";
import { RowsTable, StepChart } from "./charts.tsx";
import { FigureText, type OnCite } from "./FigureText.tsx";
import { highlightSql, SqlEditor } from "./Sql.tsx";

export const VERDICTS = {
  clue: { label: "Clue", style: "bg-mist text-ink" },
  ruled_out: { label: "Ruled out", style: "border border-line text-soft" },
  cause: { label: "Cause", style: "bg-mark text-ink" },
};
type Tab = "chart" | "rows" | "sql";

interface Props {
  number: number;
  step: Step;
  tables: Table[];
  workspace: Workspace;
  cited: Reference | null;
  onCite: OnCite;
  onPin?: (step: Step) => void;
  pinned: boolean;
}

export function StepCard({ number, step, tables, workspace, cited, onCite, onPin, pinned }: Props) {
  const card = useRef<HTMLElement>(null);
  const [tab, setTab] = useState<Tab>(step.chart.kind === "table" ? "rows" : "chart");
  const [sql, setSql] = useState(step.sql);
  /** The visitor's own version of the query. The finding keeps citing the original result. */
  const [own, setOwn] = useState<Table | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const citedHere = cited?.step === number ? cited : null;

  useEffect(() => {
    if (!citedHere) return;
    setOwn(null);
    setTab("rows");
    card.current!.scrollIntoView({ block: "center" });
  }, [citedHere]);

  const run = async () => {
    setRunning(true);
    setError(null);
    try {
      setOwn(await workspace.query(sql));
      setTab("rows");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setRunning(false);
  };
  const restore = () => {
    setOwn(null);
    setSql(step.sql);
    setError(null);
  };

  const table = own ?? step.table;
  let chartProblem: string | null = null;
  if (own) {
    try {
      checkChart(step.chart, own);
    } catch (e) {
      chartProblem = (e as Error).message;
    }
  }

  return (
    <article ref={card} className="rise rounded-xl border border-line bg-white p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <h2 className="min-w-0 flex-1 basis-64 text-lg font-semibold leading-snug">
          <span className="mr-2 text-soft">{number}</span>
          {step.question}
        </h2>
        <div role="tablist" className="flex rounded-lg bg-mist p-0.5 text-sm">
          {(["chart", "rows", "sql"] as Tab[]).filter((t) => t !== "chart" || step.chart.kind !== "table").map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded-md px-2.5 py-1 font-medium ${tab === t ? "bg-white shadow-sm" : "text-soft hover:text-ink"}`}>
              {{ chart: "Chart", rows: "Rows", sql: "SQL" }[t]}
            </button>
          ))}
        </div>
      </header>

      <div className="mt-4">
        {tab === "chart" && (chartProblem ? <p className="text-sm text-soft">Your version cannot be drawn. {chartProblem}</p> : <StepChart spec={step.chart} table={table} />)}
        {tab === "rows" && <RowsTable table={table} cited={own ? undefined : (citedHere ?? undefined)} />}
        {tab === "sql" && (
          <>
            <SqlEditor label={`SQL of step ${number}`} value={sql} onChange={setSql} onRun={run} />
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <button onClick={run} disabled={running} className="rounded-lg bg-pine px-3.5 py-1.5 text-sm font-medium text-white hover:bg-pine-light">{running ? "Running" : "Run query"}</button>
              <span className="text-sm text-soft">Change anything you like. It runs in your browser.</span>
            </div>
            {error && <p role="alert" className="mt-2 text-sm text-alert">{error}</p>}
          </>
        )}
      </div>

      {own && (
        <p className="mt-3 flex flex-wrap items-center gap-x-3 rounded-lg bg-mist px-3 py-2 text-sm">
          You are looking at your version of the query. The finding below still uses the original result.
          <button onClick={restore} className="font-medium text-leaf hover:underline">Restore the original</button>
        </p>
      )}

      {step.finding && (
        <div className="rise mt-4 flex items-start gap-3 border-t border-line pt-4">
          <span className={`mt-0.5 shrink-0 rounded-md px-2 py-0.5 text-sm font-semibold ${VERDICTS[step.finding.verdict].style}`}>{VERDICTS[step.finding.verdict].label}</span>
          <p className="min-w-0 leading-relaxed"><FigureText text={step.finding.text} tables={tables} cited={cited} onCite={onCite} /></p>
        </div>
      )}
      {onPin && step.finding && step.chart.kind !== "table" && (
        <button onClick={() => onPin(step)} disabled={pinned} className="mt-3 text-sm font-medium text-leaf hover:underline disabled:cursor-default disabled:text-soft disabled:no-underline">
          {pinned ? "Pinned to the dashboard" : "Pin this chart to the dashboard"}
        </button>
      )}
    </article>
  );
}

/** The step while its query is being written and run. */
export function PendingStep({ number, question, sql }: { number: number; question: string; sql: string }) {
  const box = useRef<HTMLPreElement>(null);
  const [length, setLength] = useState(0);
  useLayoutEffect(() => {
    const start = performance.now();
    let frame = 0;
    const type = (now: number) => {
      const done = Math.min(1, (now - start) / 650);
      setLength(Math.round(sql.length * done));
      box.current!.scrollTop = box.current!.scrollHeight;
      if (done < 1) frame = requestAnimationFrame(type);
    };
    frame = requestAnimationFrame(type);
    return () => cancelAnimationFrame(frame);
  }, [sql]);
  return (
    <article className="rise rounded-xl border border-line bg-white p-4 sm:p-5">
      <h2 className="text-lg font-semibold leading-snug"><span className="mr-2 text-soft">{number}</span>{question}</h2>
      <pre ref={box} className="sql mt-4 h-56 overflow-hidden rounded-lg bg-mist p-3">{highlightSql(sql.slice(0, length))}</pre>
    </article>
  );
}
