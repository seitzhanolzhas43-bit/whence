import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { Cell, Table } from "../data/workspace.ts";
import type { ChartSpec } from "../investigate/protocol.ts";
import { formatNumber } from "../investigate/references.ts";

type Unit = ChartSpec["unit"];
export interface Series {
  name: string;
  values: (number | null)[];
}
const COLORS = ["#0b7a5e", "#e0791b", "#5b63d3"];
const BARS_SHOWN = 10;

export const readable = (column: string) => {
  const words = column.replaceAll("_", " ").replace(/\bpct\b/g, "%").trim();
  const named = words.replace(/\b(january|february|march|april|june|july|august|september|october|november|december)\b/g, (m) => m[0].toUpperCase() + m.slice(1));
  return named[0].toUpperCase() + named.slice(1);
};

export function StepChart({ spec, table }: { spec: ChartSpec; table: Table }) {
  const column = (name: string) => table.columns.indexOf(name);
  const x = table.rows.map((row) => String(row[column(spec.x)] ?? "none"));
  const series = spec.y.map((name) => ({ name: readable(name), values: table.rows.map((row) => row[column(name)] as number | null) }));
  if (!table.rows.length) return <p className="text-sm text-soft">The query returned no rows.</p>;
  return spec.kind === "line" && x.length > 1 ? (
    <LineChart x={x} series={series} unit={spec.unit} highlight={spec.highlight} />
  ) : (
    <BarChart x={x} series={series} unit={spec.unit} highlight={spec.highlight} />
  );
}

function Legend({ series, colors = COLORS }: { series: Series[]; colors?: string[] }) {
  if (series.length < 2) return <p className="mb-2 text-sm text-soft">{series[0].name}</p>;
  return (
    <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-soft">
      {series.map((s, i) => (
        <li key={s.name} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: colors[i] }} />
          {s.name}
        </li>
      ))}
    </ul>
  );
}

// --- bars -----------------------------------------------------------------

export function BarChart({ x, series, unit, highlight = [], colors = COLORS }: { x: string[]; series: Series[]; unit: Unit; highlight?: string[]; colors?: string[] }) {
  const [all, setAll] = useState(false);
  const values = series.flatMap((s) => s.values.map((v) => v ?? 0));
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const share = (v: number) => (max === min ? 0 : (Math.abs(v) / (max - min)) * 100);
  const zero = max === min ? 0 : (-min / (max - min)) * 100;
  // The items that carry the finding stay visible when the list is cut.
  const cut = x.length > BARS_SHOWN + 2 && !all;
  const visible = x.map((_, i) => i).filter((i) => !cut || i < BARS_SHOWN || highlight.includes(x[i]));
  const marked = highlight.some((h) => x.includes(h));
  return (
    <div>
      <Legend series={series} colors={colors} />
      <ul className="space-y-2.5">
        {visible.map((i) => (
          <li key={i} className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)]">
            <span className={`text-right text-sm leading-tight ${marked && highlight.includes(x[i]) ? "font-semibold" : ""}`}>{axisLabel(x[i], true)}</span>
            <div className="space-y-0.5 pr-16">
              {series.map((s, n) => {
                const v = s.values[i];
                return (
                  <div key={s.name} className="relative h-4" title={`${s.name}: ${v === null ? "no value" : formatNumber(v, unit)}`}>
                    {v !== null && (
                      <>
                        <div
                          className="grow-x absolute inset-y-0.5"
                          style={{
                            left: `${v < 0 ? zero - share(v) : zero}%`,
                            width: `max(${v === 0 ? 0 : 2}px, ${share(v)}%)`,
                            background: colors[n],
                            opacity: marked && !highlight.includes(x[i]) ? 0.38 : 1,
                            borderRadius: v < 0 ? "4px 0 0 4px" : "0 4px 4px 0",
                          }}
                        />
                        <span className="absolute top-1/2 -translate-y-1/2 whitespace-nowrap pl-1.5 text-xs" style={{ left: `${v < 0 ? zero : zero + share(v)}%` }}>
                          {formatNumber(v, unit)}
                        </span>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
      {cut && (
        <button onClick={() => setAll(true)} className="mt-3 text-sm font-medium text-leaf hover:underline">
          Show all {x.length}
        </button>
      )}
    </div>
  );
}

// --- lines ----------------------------------------------------------------

const shortMonth = (iso: string) => new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, 1).toLocaleDateString("en-US", { month: "short" });
const isDate = (v: string) => /^\d{4}-\d\d(-\d\d)?$/.test(v);
export function axisLabel(v: string, full = false): string {
  if (!isDate(v)) return v;
  if (v.length === 10) return `${shortMonth(v)} ${Number(v.slice(8))}${full ? `, ${v.slice(0, 4)}` : ""}`;
  return full || v.endsWith("-01") ? `${shortMonth(v)} ${v.slice(0, 4)}` : shortMonth(v);
}

function niceTicks(min: number, max: number): number[] {
  const rough = (max - min) / 3 || 1;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough)!;
  const ticks = [];
  for (let t = Math.floor(min / step) * step; t < max + step; t += step) ticks.push(t);
  return ticks;
}
const compact = (v: number, unit: Unit) => {
  const text = Math.abs(v) >= 1e6 ? `${v / 1e6}M` : Math.abs(v) >= 1e4 ? `${v / 1e3}K` : v.toLocaleString("en-US");
  return unit === "usd" ? `$${text}` : unit === "percent" ? `${text}%` : text;
};

interface LineProps {
  x: string[];
  series: Series[];
  unit: Unit;
  highlight?: string[];
  height?: number;
  /** Light lines for the dark hero. */
  onPine?: boolean;
  selected?: string;
  onSelect?: (x: string) => void;
  /** Something to pin to the first highlighted point. */
  callout?: ReactNode;
}

export function LineChart({ x, series, unit, highlight = [], height = 230, onPine = false, selected, onSelect, callout }: LineProps) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const title = useId();
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  const values = series.flatMap((s) => s.values).filter((v) => v !== null);
  const ticks = niceTicks(Math.min(0, ...values), Math.max(0, ...values));
  const [low, high] = [ticks[0], ticks[ticks.length - 1]];
  const pad = { left: 48, right: 14, top: 12, bottom: 26 };
  const px = (i: number) => pad.left + (i / (x.length - 1)) * (width - pad.left - pad.right);
  const py = (v: number) => pad.top + (1 - (v - low) / (high - low)) * (height - pad.top - pad.bottom);
  const path = (s: Series) => {
    let pen = "M";
    return s.values.map((v, i) => {
      if (v === null) {
        pen = "M";
        return "";
      }
      const command = `${pen}${px(i).toFixed(1)} ${py(v).toFixed(1)}`;
      pen = "L";
      return command;
    }).join("");
  };
  const every = Math.max(1, Math.ceil(x.length / Math.max(1, Math.floor((width - 60) / 62))));
  const marks = highlight.map((h) => x.indexOf(h)).filter((i) => i >= 0);
  const colors = onPine ? ["#ffffff"] : COLORS;
  const text = onPine ? "#bcd6ca" : "#52645b";
  const grid = onPine ? "#2c6350" : "#e3ebe6";
  const surface = onPine ? "#0d3b2e" : "#ffffff";
  const nearest = (clientX: number) => {
    const rect = box.current!.getBoundingClientRect();
    return Math.min(x.length - 1, Math.max(0, Math.round(((clientX - rect.left - pad.left) / (width - pad.left - pad.right)) * (x.length - 1))));
  };

  return (
    <div>
      {!onPine && <Legend series={series} />}
      <div
        ref={box}
        className="relative"
        style={{ height }}
        onPointerMove={(e) => setHover(nearest(e.clientX))}
        onPointerLeave={() => setHover(null)}
        onClick={onSelect && ((e) => onSelect(x[nearest(e.clientX)]))}
      >
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-labelledby={title} className={onSelect ? "cursor-pointer" : ""}>
            <title id={title}>{`${series.map((s) => s.name).join(", ")} from ${axisLabel(x[0], true)} to ${axisLabel(x[x.length - 1], true)}`}</title>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={pad.left} x2={width - pad.right} y1={py(t)} y2={py(t)} stroke={grid} />
                <text x={pad.left - 8} y={py(t) + 4} textAnchor="end" fontSize="12" fill={text} >{compact(t, unit)}</text>
              </g>
            ))}
            {x.map((label, i) => (x.length - 1 - i) % every === 0 && (
              <text key={i} x={px(i)} y={height - 6} textAnchor={i === x.length - 1 && !onPine ? "end" : "middle"} fontSize="12" fill={text}>{axisLabel(label)}</text>
            ))}
            {marks.map((i) => <line key={i} x1={px(i)} x2={px(i)} y1={pad.top} y2={height - pad.bottom} stroke="#ffd84d" strokeWidth={onPine ? 1.5 : 10} opacity={onPine ? 0.9 : 0.5} />)}
            {series.map((s, n) => <path key={s.name} d={path(s)} pathLength={1} className="draw" fill="none" stroke={colors[n]} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />)}
            {hover !== null && <line x1={px(hover)} x2={px(hover)} y1={pad.top} y2={height - pad.bottom} stroke={text} opacity="0.6" />}
            {[...new Set([...marks, ...(selected ? [x.indexOf(selected)] : []), ...(hover === null ? [] : [hover])])].map((i) =>
              series.map((s, n) => s.values[i] !== null && (
                <circle key={`${i}-${n}`} cx={px(i)} cy={py(s.values[i]!)} r={marks.includes(i) && onPine ? 7 : 4.5} fill={marks.includes(i) && onPine ? "#ffd84d" : colors[n]} stroke={surface} strokeWidth="2" />
              )),
            )}
          </svg>
        )}
        {width > 0 && callout && marks.length > 0 && (
          <div className="absolute -translate-x-1/2" style={{ left: px(marks[0]), top: py(series[0].values[marks[0]]!) + 16 }}>{callout}</div>
        )}
        {hover !== null && (
          <div className="pointer-events-none absolute top-0 z-10 rounded-md border border-line bg-white px-2.5 py-1.5 text-sm text-ink shadow-lg" style={px(hover) > width / 2 ? { right: width - px(hover) + 12 } : { left: px(hover) + 12 }}>
            <p className="text-xs text-soft">{axisLabel(x[hover], true)}</p>
            {series.map((s, n) => (
              <p key={s.name} className="flex items-center gap-2 whitespace-nowrap">
                {series.length > 1 && <span className="h-0.5 w-3" style={{ background: COLORS[n] }} />}
                <strong >{s.values[hover] === null ? "no value" : formatNumber(s.values[hover]!, unit)}</strong>
                {series.length > 1 && <span className="text-soft">{s.name}</span>}
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// --- rows -----------------------------------------------------------------

const ROWS_SHOWN = 200;
export interface CellAddress {
  row: number;
  column: string;
}

export function RowsTable({ table, cited }: { table: Table; cited?: CellAddress }) {
  const target = useRef<HTMLTableCellElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!cited || !target.current) return;
    // Scrolls inside the table only; the page itself is moved by the step card.
    const cell = target.current;
    box.current!.scrollTo({ left: cell.offsetLeft - box.current!.clientWidth / 2 + cell.offsetWidth / 2, top: cell.offsetTop - box.current!.clientHeight / 2 });
  }, [cited]);
  const show = (v: Cell) => (v === null ? "" : typeof v === "number" ? v.toLocaleString("en-US", { maximumFractionDigits: 2 }) : v);
  return (
    <div ref={box} className="relative max-h-80 overflow-auto rounded-lg border border-line">
      <table className="w-full border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <th className="sticky top-0 border-b border-line bg-mist px-2 py-1.5" aria-label="Row" />
            {table.columns.map((c, i) => <th key={c} className={`${i === 0 ? "left-0 z-20" : "z-10"} sticky top-0 whitespace-nowrap border-b border-line bg-mist px-3 py-1.5 text-left font-medium text-soft`}>{readable(c)}</th>)}
          </tr>
        </thead>
        <tbody>
          {table.rows.slice(0, ROWS_SHOWN).map((row, r) => (
            <tr key={r}>
              <td className="border-b border-line px-2 py-1.5 text-right text-xs text-soft">{r + 1}</td>
              {row.map((v, c) => {
                const isCited = cited?.row === r + 1 && cited.column === table.columns[c];
                return (
                  <td key={c} ref={isCited ? target : undefined} className={`max-w-40 truncate sm:max-w-72 whitespace-nowrap border-b border-line px-3 py-1.5 ${typeof v === "number" ? "text-right" : ""} ${isCited ? "cell-cited" : cited?.row === r + 1 ? "bg-mark-wash" : c === 0 ? "bg-white" : ""} ${c === 0 ? "sticky left-0" : ""}`}>
                    {show(v)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {table.rows.length > ROWS_SHOWN && <p className="px-3 py-2 text-sm text-soft">First {ROWS_SHOWN} of {table.truncated ? "more than " : ""}{table.rows.length} rows.</p>}
    </div>
  );
}
