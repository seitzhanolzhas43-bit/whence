import { QueryError, type Table, type Workspace } from "../data/workspace.ts";
import { AnswerSchema, RecordFindingSchema, RunQuerySchema, type Answer, type ChartSpec, type ToolCall, type Verdict } from "./protocol.ts";
import { parseText } from "./references.ts";
import { z } from "zod";

export interface Step {
  question: string;
  sql: string;
  chart: ChartSpec;
  table: Table;
  finding?: { verdict: Verdict; text: string };
}
export interface Investigation {
  question: string;
  steps: Step[];
  answer?: Answer;
}

export const MAX_STEPS = 9;
const ROWS_SHOWN = 60;

/**
 * Carries out one tool call. Live runs, recordings and replays all go through here,
 * so a recorded example runs its SQL again in the visitor's browser.
 */
export async function applyCall(state: Investigation, call: ToolCall, workspace: Workspace): Promise<{ state: Investigation; reply: string }> {
  if (state.answer) throw new QueryError("The investigation is already answered.");
  const tables = state.steps.map((s) => s.table);

  if (call.name === "run_query") {
    if (state.steps.length === MAX_STEPS) throw new QueryError(`The limit of ${MAX_STEPS} queries is reached. Answer with what you have.`);
    const { question, sql, chart } = parse(RunQuerySchema, call.input);
    const table = await workspace.query(sql);
    checkChart(chart, table);
    return { state: { ...state, steps: [...state.steps, { question, sql, chart, table }] }, reply: describe(state.steps.length + 1, table) };
  }

  if (call.name === "record_finding") {
    const { step, verdict, finding } = parse(RecordFindingSchema, call.input);
    if (!state.steps[step - 1]) throw new QueryError(`There is no step ${step}.`);
    if (state.steps[step - 1].finding) throw new QueryError(`Step ${step} already has a finding.`);
    parseText(finding, tables);
    const steps = state.steps.map((s, i) => (i === step - 1 ? { ...s, finding: { verdict, text: finding } } : s));
    return { state: { ...state, steps }, reply: "Recorded." };
  }

  if (call.name === "answer") {
    const answer = parse(AnswerSchema, call.input);
    const open = state.steps.findIndex((s) => !s.finding);
    if (open >= 0) throw new QueryError(`Step ${open + 1} has no finding yet.`);
    for (const text of [answer.headline, answer.explanation, answer.caveat, ...answer.actions, ...answer.follow_ups, ...answer.key_figures.map((f) => f.label)]) parseText(text, tables);
    for (const { value } of answer.key_figures) {
      const segments = parseText(value, tables);
      if (segments.length !== 1 || segments[0].kind !== "figure") throw new QueryError(`The key figure "${value}" must be exactly one reference.`);
    }
    return { state: { ...state, answer }, reply: "Answered." };
  }

  throw new QueryError(`Unknown tool "${call.name}".`);
}

function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) throw new QueryError(z.prettifyError(result.error));
  return result.data;
}

export function checkChart(chart: ChartSpec, table: Table) {
  const missing = [chart.x, ...chart.y].find((c) => !table.columns.includes(c));
  if (missing) throw new QueryError(`The chart uses the column "${missing}", the result has: ${table.columns.join(", ")}.`);
  if (chart.kind === "table") return;
  for (const y of chart.y) {
    const i = table.columns.indexOf(y);
    if (table.rows.some((row) => typeof row[i] === "string")) throw new QueryError(`The chart draws "${y}", which holds text.`);
  }
}

function describe(step: number, table: Table): string {
  if (!table.rows.length) return `Step ${step}: no rows. Columns: ${table.columns.join(", ")}`;
  const rows = table.rows.slice(0, ROWS_SHOWN).map((row, i) => `r${i + 1} | ${row.map((v) => (typeof v === "number" ? Math.round(v * 1000) / 1000 : (v ?? "NULL"))).join(" | ")}`);
  const more = table.rows.length > ROWS_SHOWN ? `\n(${table.truncated ? "more than " : ""}${table.rows.length} rows, first ${ROWS_SHOWN} shown)` : "";
  return `Step ${step}:\nrow | ${table.columns.join(" | ")}\n${rows.join("\n")}${more}`;
}
