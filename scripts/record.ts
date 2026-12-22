// Records one Example run: a model that sees only the prompt, the tools and the question answers through this script.
//   node scripts/record.ts start <question id> <run file>    prints the task
//   node scripts/record.ts call <run file> <tool> <json file>  carries out one tool call and prints the reply
import { readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { QueryError } from "../src/data/workspace.ts";
import { EXAMPLE_QUESTIONS } from "../src/examples/questions.ts";
import type { ExampleRun } from "../src/examples/run.ts";
import { applyCall, type Investigation } from "../src/investigate/investigation.ts";
import { firstMessage, SYSTEM_PROMPT } from "../src/investigate/prompt.ts";
import { TOOLS } from "../src/investigate/protocol.ts";
import { openShop } from "./open-shop.ts";

const workspace = await openShop();
const [command, ...args] = process.argv.slice(2);

if (command === "start") {
  const [id, file] = args;
  const example = EXAMPLE_QUESTIONS.find((q) => q.id === id);
  if (!example) throw new Error(`Unknown question "${id}"`);
  const run: ExampleRun = { meta: { model: "claude-opus-5-6", recordedAt: new Date().toISOString().slice(0, 10) }, question: example.question, calls: [], rejected: 0 };
  writeFileSync(file, JSON.stringify(run, null, 2));
  console.log(`${SYSTEM_PROMPT}\n\n=== TOOLS ===\n${TOOLS.map((t) => `${t.name}: ${t.description}\n${JSON.stringify(z.toJSONSchema(t.schema))}`).join("\n\n")}\n\n=== MESSAGE ===\n${await firstMessage(example.question, workspace)}`);
} else if (command === "call") {
  const [file, name, inputFile] = args;
  const run: ExampleRun = JSON.parse(readFileSync(file, "utf8"));
  const call = { name, input: JSON.parse(readFileSync(inputFile, "utf8")) };
  let state: Investigation = { question: run.question, steps: [] };
  for (const earlier of run.calls) state = (await applyCall(state, earlier, workspace)).state;
  try {
    console.log((await applyCall(state, call, workspace)).reply);
    run.calls.push(call);
  } catch (e) {
    if (!(e instanceof QueryError)) throw e;
    run.rejected++;
    console.log(`ERROR: ${e.message}`);
  }
  writeFileSync(file, JSON.stringify(run, null, 2));
} else {
  throw new Error("Use start or call");
}
