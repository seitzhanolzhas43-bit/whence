// Runs every recorded example again and tests it against the events planted in scripts/shop.ts. Usage: npm run check
import { readFileSync } from "node:fs";
import { EXAMPLE_QUESTIONS, type ExampleId } from "../src/examples/questions.ts";
import type { ExampleRun } from "../src/examples/run.ts";
import { applyCall, type Investigation } from "../src/investigate/investigation.ts";
import type { Answer } from "../src/investigate/protocol.ts";
import { day, parseText } from "../src/investigate/references.ts";
import { openShop } from "./open-shop.ts";
import { PLANTED } from "./shop.ts";

interface Outcome {
  answer: Answer;
  /** The answer as the reader sees it, figures filled in. */
  headline: string;
  explanation: string;
  actions: string;
  ruledOut: string;
}

const EXPECTED: Record<ExampleId, (o: Outcome) => Record<string, boolean>> = {
  march: ({ answer, headline, explanation, ruledOut }) => ({
    "is answered": answer.answerable,
    "blames the sold-out tents": /tents were sold out/.test(headline),
    "names both delivery dates": explanation.includes(day(PLANTED.lateShipment.expectedOn)) && explanation.includes(day(PLANTED.lateShipment.receivedOn)),
    "rules out the cut in social ads": ruledOut.includes("Social ads"),
  }),
  customers: ({ answer, explanation }) => ({
    "is answered": answer.answerable,
    "finds the dropped shoe": explanation.includes(PLANTED.discontinued.product),
    "gives the date it was dropped": explanation.includes(day(PLANTED.discontinued.on)),
  }),
  reorder: ({ answer, actions }) => ({
    "is answered": answer.answerable,
    "orders all four products": PLANTED.reorderNow.every((name) => actions.includes(name)),
    "does not order what is on its way": !actions.includes(PLANTED.onItsWay.product),
  }),
  discounts: ({ answer, headline }) => ({
    "is answered": answer.answerable,
    "does not credit any code with extra sales": PLANTED.uselessCodes.every((code) => headline.includes(code)) && headline.startsWith("Mostly no"),
  }),
  delivery: ({ answer }) => ({ "says the data cannot answer": !answer.answerable }),
};

const workspace = await openShop();
let failed = 0;
for (const { id, question } of EXAMPLE_QUESTIONS) {
  const run: ExampleRun = JSON.parse(readFileSync(`src/examples/runs/${id}.json`, "utf8"));
  if (run.question !== question) throw new Error(`${id}: recorded for another question`);
  let state: Investigation = { question, steps: [] };
  let slowest = 0;
  // applyCall also resolves every reference and rejects figures typed by hand.
  for (const call of run.calls) {
    const start = performance.now();
    state = (await applyCall(state, call, workspace)).state;
    slowest = Math.max(slowest, performance.now() - start);
  }
  const { answer, steps } = state;
  if (!answer) throw new Error(`${id}: no answer`);
  const tables = steps.map((s) => s.table);
  const read = (text: string) => parseText(text, tables).map((s) => s.text).join("");
  const outcome: Outcome = {
    answer,
    headline: read(answer.headline),
    explanation: read(answer.explanation),
    actions: answer.actions.map(read).join("\n"),
    ruledOut: steps.filter((s) => s.finding!.verdict === "ruled_out").map((s) => read(s.finding!.text)).join("\n"),
  };
  console.log(`\n${question}  (${steps.length} queries, slowest ${Math.round(slowest)} ms, ${run.rejected} calls sent back while recording)\n  ${outcome.headline}`);
  for (const [check, passed] of Object.entries(EXPECTED[id](outcome))) {
    console.log(`  ${passed ? "ok  " : "FAIL"} ${check}`);
    if (!passed) failed++;
  }
}
if (failed) {
  console.error(`\n${failed} checks failed`);
  process.exit(1);
}
