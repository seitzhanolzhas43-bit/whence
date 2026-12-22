import { z } from "zod";

// What the model may do: run a query, say what it learned from it, answer. Descriptions here are part of the prompt.

export const ChartSchema = z.object({
  kind: z.enum(["line", "bar", "table"]).describe("line for a value over time, bar to compare items, table when neither helps"),
  x: z.string().describe("Column with the dates or item names"),
  y: z.array(z.string()).min(1).max(3).describe("Numeric columns to draw, all in the same unit"),
  unit: z.enum(["usd", "number", "percent"]).describe("Unit of the y columns. percent means 12.5 is shown as 12.5%"),
  highlight: z.array(z.string()).max(6).describe("Values of x that carry the finding, exactly as in the result. Empty if none stands out"),
});

export const RunQuerySchema = z.object({
  question: z.string().max(90).describe("What this query checks, as a short plain question a shop owner would ask"),
  sql: z.string().describe("One SQLite SELECT, on several indented lines"),
  chart: ChartSchema,
});

export const RecordFindingSchema = z.object({
  step: z.int().describe("Number of the query the finding comes from"),
  verdict: z.enum(["clue", "ruled_out", "cause"]).describe("clue: narrows the search. ruled_out: a plausible explanation the data does not support. cause: explains the answer"),
  finding: z.string().max(420).describe("One or two sentences. Every figure is a reference"),
});

export const AnswerSchema = z.object({
  answerable: z.boolean().describe("false when the data does not hold what the question asks for"),
  headline: z.string().max(170).describe("The answer in one sentence"),
  key_figures: z.array(z.object({ value: z.string().describe("Exactly one reference"), label: z.string().max(60) })).max(3).describe("The figures a reader should remember, most important first"),
  explanation: z.string().max(900).describe("Two to four sentences that connect the findings. Every figure is a reference"),
  actions: z.array(z.string().max(260)).max(4).describe("What to do about it, most valuable first, each one concrete"),
  caveat: z.string().max(320).describe("What the data cannot show, or the assumption the answer rests on"),
  follow_ups: z.array(z.string().max(100)).max(3).describe("Good next questions that this data can answer"),
});

export type ChartSpec = z.infer<typeof ChartSchema>;
export type Answer = z.infer<typeof AnswerSchema>;
export type Verdict = z.infer<typeof RecordFindingSchema>["verdict"];

export const TOOLS = [
  { name: "run_query", description: "Runs one read-only SQLite query and returns its rows, numbered r1, r2, ... The first successful query is step 1, the next one step 2.", schema: RunQuerySchema },
  { name: "record_finding", description: "Writes down what one query showed. Every query gets one finding.", schema: RecordFindingSchema },
  { name: "answer", description: "Gives the final answer and ends the investigation. Call it once, after every query has its finding.", schema: AnswerSchema },
] as const;

export interface ToolCall {
  name: string;
  input: unknown;
}
