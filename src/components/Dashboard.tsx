import { useEffect, useState } from "react";
import { EXAMPLE_QUESTIONS } from "../examples/questions.ts";
import type { Table, Workspace } from "../data/workspace.ts";
import type { ChartSpec } from "../investigate/protocol.ts";
import { formatNumber, month as monthName } from "../investigate/references.ts";
import { AskBar } from "./AskBar.tsx";
import { axisLabel, BarChart, LineChart, StepChart } from "./charts.tsx";
import { BREAKDOWN, MONTHS } from "./dashboardQueries.ts";

export interface Pin {
  question: string;
  sql: string;
  chart: ChartSpec;
}
interface Month {
  month: string;
  revenue: number;
  orders: number;
  average_order: number;
  visits: number;
  visitors_who_bought: number;
}
interface Numbers {
  months: Month[];
  categories: Table;
  channels: Table;
  products: Table;
}
const DIP = "2026-03";

export function useNumbers(workspace: Workspace | null): Numbers | null {
  const [numbers, setNumbers] = useState<Numbers | null>(null);
  useEffect(() => {
    if (!workspace) return;
    Promise.all([workspace.query(MONTHS), workspace.query(BREAKDOWN("p.category")), workspace.query(BREAKDOWN("o.channel")), workspace.query(BREAKDOWN("p.name"))]).then(([months, categories, channels, products]) =>
      setNumbers({ months: months.rows.map((row) => Object.fromEntries(months.columns.map((c, i) => [c, row[i]])) as unknown as Month), categories, channels, products }),
    );
  }, [workspace]);
  return numbers;
}

interface Props {
  numbers: Numbers | null;
  workspace: Workspace | null;
  pins: Pin[];
  onUnpin: (pin: Pin) => void;
  onAsk: (question: string) => void;
}

export function Dashboard({ numbers, workspace, pins, onUnpin, onAsk }: Props) {
  const [selected, setSelected] = useState("2026-04");
  if (!numbers || !workspace) {
    return (
      <main className="grid min-h-[70vh] place-items-center bg-pine text-lg text-pale">
        <p className="pulse">Loading two years of orders</p>
      </main>
    );
  }
  const { months } = numbers;
  const at = months.findIndex((m) => m.month === selected);
  const dip = months.findIndex((m) => m.month === DIP);
  const fall = 100 * (1 - months[dip].revenue / months[dip - 1].revenue);

  return (
    <main>
      <div className="on-pine bg-pine text-white">
        <div className="mx-auto grid max-w-[1280px] items-center gap-x-10 gap-y-6 px-4 pb-7 pt-8 sm:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]">
          <div>
            <h1 className="text-4xl font-bold leading-[1.05] tracking-tight text-balance sm:text-5xl">Revenue fell {formatNumber(Math.round(fall), "percent")} in March</h1>
            <p className="mt-4 max-w-md text-lg leading-snug text-pale">
              {formatNumber(months[dip].revenue, "usd")}, down from {formatNumber(months[dip - 1].revenue, "usd")} in February. A dashboard stops here. This one tells you why.
            </p>
            <a href="#/ask/march" className="mt-6 inline-block rounded-lg bg-mark px-5 py-3 text-lg font-semibold text-ink hover:bg-[#ffe27a]">Find out why</a>
          </div>
          <LineChart
            onPine
            height={300}
            x={months.map((m) => m.month)}
            series={[{ name: "Revenue", values: months.map((m) => m.revenue) }]}
            unit="usd"
            highlight={[DIP]}
            selected={selected}
            onSelect={setSelected}
            callout={<a href="#/ask/march" onClick={(e) => e.stopPropagation()} className="block rounded-md bg-mark px-2.5 py-1 text-sm font-semibold text-ink hover:bg-[#ffe27a]">Why?</a>}
          />
        </div>
        <div className="mx-auto max-w-[1280px] px-4 pb-8 sm:px-6">
          <AskBar onAsk={onAsk} />
          <ul className="mt-3 flex flex-wrap gap-2">
            {EXAMPLE_QUESTIONS.map(({ id, question }) => (
              <li key={id}><a href={`#/ask/${id}`} className="block rounded-lg border border-pale/40 px-3 py-1.5 text-[15px] hover:bg-pine-light">{question}</a></li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6">
        {pins.length > 0 && (
          <section className="mb-10">
            <h2 className="text-2xl font-bold">Pinned from your questions</h2>
            <div className="mt-4 grid gap-5 lg:grid-cols-2">
              {pins.map((pin) => <PinnedChart key={pin.sql} pin={pin} workspace={workspace} onUnpin={() => onUnpin(pin)} />)}
            </div>
          </section>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-bold">{monthName(selected)}</h2>
          <label className="flex items-center gap-2 text-[15px] text-soft">
            Month
            <select id="month" value={selected} onChange={(e) => setSelected(e.target.value)} className="rounded-lg border border-line bg-white px-3 py-2 text-base text-ink">
              {months.toReversed().map((m) => <option key={m.month} value={m.month}>{monthName(m.month)}</option>)}
            </select>
          </label>
        </div>
        <Kpis now={months[at]} before={months[at - 1]} />
        <div className="mt-8 grid gap-x-10 gap-y-9 lg:grid-cols-2">
          <Breakdown title="Revenue by category" table={numbers.categories} month={selected} before={months[at - 1]?.month} />
          <Breakdown title="Revenue by channel" table={numbers.channels} month={selected} before={months[at - 1]?.month} />
        </div>
        <TopProducts table={numbers.products} month={selected} before={months[at - 1]?.month} />
      </div>
    </main>
  );
}

function Kpis({ now, before }: { now: Month; before?: Month }) {
  const tiles: [string, keyof Omit<Month, "month">, "usd" | "number" | "percent"][] = [
    ["Revenue", "revenue", "usd"],
    ["Orders", "orders", "number"],
    ["Average order", "average_order", "usd"],
    ["Visits", "visits", "number"],
    ["Visitors who bought", "visitors_who_bought", "percent"],
  ];
  return (
    <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-5 border-y border-line py-5 sm:grid-cols-3 lg:grid-cols-5">
      {tiles.map(([label, key, unit]) => {
        const change = before ? 100 * (now[key] / before[key] - 1) : null;
        return (
          <div key={key}>
            <dt className="text-[15px] text-soft">{label}</dt>
            <dd className="mt-0.5 text-3xl font-bold tracking-tight">{unit === "percent" ? `${now[key].toFixed(2)}%` : formatNumber(Math.round(now[key]), unit)}</dd>
            {change !== null && (
              <dd className={`text-sm font-medium ${change < 0 ? "text-alert" : "text-leaf"}`}>
                {change < 0 ? "▼" : "▲"} {formatNumber(Math.abs(change), "percent")} <span className="font-normal text-soft">vs {axisLabel(before!.month, true)}</span>
              </dd>
            )}
          </div>
        );
      })}
    </dl>
  );
}

/** One month's items with the month before, biggest first. */
function compare(table: Table, month: string, before?: string) {
  const of = (m?: string) => new Map(table.rows.filter((row) => row[0] === m).map((row) => [row[1] as string, row[2] as number]));
  const [now, past] = [of(month), of(before)];
  return [...new Set([...now.keys(), ...past.keys()])].map((item) => ({ item, now: now.get(item) ?? 0, before: past.get(item) ?? 0 })).sort((a, b) => b.now - a.now);
}

function Breakdown({ title, table, month, before }: { title: string; table: Table; month: string; before?: string }) {
  const items = compare(table, month, before);
  const series = [{ name: axisLabel(month, true), values: items.map((i) => i.now) }];
  if (before) series.push({ name: axisLabel(before, true), values: items.map((i) => i.before) });
  return (
    <section>
      <h3 className="mb-3 text-lg font-semibold">{title}</h3>
      <BarChart x={items.map((i) => i.item)} series={series} unit="usd" colors={["#0b7a5e", "#b3c5bb"]} />
    </section>
  );
}

function TopProducts({ table, month, before }: { table: Table; month: string; before?: string }) {
  const items = compare(table, month, before);
  const movers = items.filter((i) => i.before > 0).sort((a, b) => a.now - a.before - (b.now - b.before));
  const lists = [
    { title: "Best sellers", rows: items.slice(0, 5) },
    { title: before ? `Biggest falls since ${monthName(before)}` : "", rows: movers.filter((i) => i.now < i.before).slice(0, 5) },
  ].filter((l) => l.title);
  return (
    <div className="mt-10 grid gap-x-10 gap-y-9 lg:grid-cols-2">
      {lists.map(({ title, rows }) => (
        <section key={title}>
          <h3 className="mb-2 text-lg font-semibold">{title}</h3>
          <table className="w-full text-[15px]">
            <tbody>
              {rows.map(({ item, now, before: past }) => (
                <tr key={item} className="border-b border-line">
                  <td className="py-2 pr-3">{item}</td>
                  <td className="py-2 text-right">{formatNumber(Math.round(now), "usd")}</td>
                  {before && <td className={`w-28 py-2 text-right ${now < past ? "text-alert" : "text-leaf"}`}>{now < past ? "-" : "+"}{formatNumber(Math.abs(Math.round(now - past)), "usd")}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}

function PinnedChart({ pin, workspace, onUnpin }: { pin: Pin; workspace: Workspace; onUnpin: () => void }) {
  const [table, setTable] = useState<Table | null>(null);
  useEffect(() => {
    workspace.query(pin.sql).then(setTable);
  }, [pin.sql, workspace]);
  return (
    <section className="rounded-xl border border-line p-5">
      <div className="mb-3 flex items-start justify-between gap-4">
        <h3 className="text-lg font-semibold leading-snug">{pin.question}</h3>
        <button onClick={onUnpin} className="shrink-0 text-sm font-medium text-leaf hover:underline">Unpin</button>
      </div>
      {table ? <StepChart spec={pin.chart} table={table} /> : <p className="pulse text-soft">Running the query</p>}
    </section>
  );
}
