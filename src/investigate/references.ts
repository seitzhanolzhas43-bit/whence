import { QueryError, type Cell, type Table } from "../data/workspace.ts";

// The model never types a figure. It writes {{s3.r1.revenue|usd}}: step 3, row 1, column "revenue", shown as dollars.
// This file turns such text into segments, and code fills in the value from the query result.

export type Format = "usd" | "number" | "percent" | "date" | "month" | "text";
export interface Reference {
  step: number;
  row: number;
  column: string;
  format: Format;
}
export type Segment = { kind: "text"; text: string } | { kind: "figure"; text: string; reference: Reference };

const REFERENCE = /\{\{\s*s(\d+)\.r(\d+)\.([^|{}]+?)\s*\|\s*(usd|number|percent|date|month|text)\s*\}\}/g;
/** A number typed by hand. Years and digits inside a name (WELCOME15) are allowed. */
const TYPED_NUMBER = /(?<![A-Za-z0-9])(?!(?:19|20)\d\d(?![\d,.%]*\d|%))\$?\d[\d,.]*%?/;

export function parseText(text: string, tables: Table[]): Segment[] {
  const segments: Segment[] = [];
  let last = 0;
  for (const match of text.matchAll(REFERENCE)) {
    if (match.index > last) segments.push({ kind: "text", text: text.slice(last, match.index) });
    const reference: Reference = { step: Number(match[1]), row: Number(match[2]), column: match[3], format: match[4] as Format };
    segments.push({ kind: "figure", text: formatCell(lookUp(reference, tables), reference), reference });
    last = match.index + match[0].length;
  }
  if (last < text.length) segments.push({ kind: "text", text: text.slice(last) });
  for (const segment of segments) {
    if (segment.kind === "figure") continue;
    if (segment.text.includes("{{") || segment.text.includes("}}")) throw new QueryError(`Broken reference in "${segment.text.trim()}". The form is {{s1.r1.column|format}}.`);
    const typed = segment.text.match(TYPED_NUMBER);
    if (typed) throw new QueryError(`"${typed[0]}" is typed by hand in "${segment.text.trim()}". Reference a cell of a query result; if no query returns this figure yet, run one that does.`);
  }
  return segments;
}

function lookUp({ step, row, column }: Reference, tables: Table[]): Cell {
  const table = tables[step - 1];
  if (!table) throw new QueryError(`There is no step ${step}.`);
  const index = table.columns.indexOf(column);
  if (index < 0) throw new QueryError(`Step ${step} has no column "${column}". Its columns: ${table.columns.join(", ")}.`);
  if (!table.rows[row - 1]) throw new QueryError(`Step ${step} has no row r${row}, only ${table.rows.length} rows.`);
  return table.rows[row - 1][index];
}

function formatCell(value: Cell, { step, row, column, format }: Reference): string {
  const where = `s${step}.r${row}.${column}`;
  if (value === null) throw new QueryError(`${where} is NULL.`);
  if (format === "text") return String(value);
  if (format === "date" || format === "month") {
    if (typeof value !== "string" || !/^\d{4}-\d\d(-\d\d)?$/.test(value)) throw new QueryError(`${where} is "${value}", not a date like 2026-03-30.`);
    return format === "date" && value.length === 10 ? day(value) : month(value);
  }
  if (typeof value !== "number") throw new QueryError(`${where} is "${value}", not a number. Use the text format.`);
  return formatNumber(value, format);
}

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const oneDigit = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const cents = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatNumber(value: number, unit: "usd" | "number" | "percent"): string {
  if (unit === "percent") return `${oneDigit.format(value)}%`;
  if (unit === "number") return (Math.abs(value) < 100 ? oneDigit : whole).format(value);
  const digits = (Math.abs(value) < 100 && !Number.isInteger(value) ? cents : whole).format(Math.abs(value));
  return `${value < 0 ? "-" : ""}$${digits}`;
}

const parts = (iso: string) => iso.split("-").map(Number);
export const day = (iso: string) => {
  const [y, m, d] = parts(iso);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "long", day: "numeric" });
};
export const month = (iso: string) => {
  const [y, m] = parts(iso);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
};
