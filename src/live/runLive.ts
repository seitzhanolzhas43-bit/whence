import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { QueryError, type Workspace } from "../data/workspace.ts";
import { applyCall, MAX_STEPS, type Investigation } from "../investigate/investigation.ts";
import { firstMessage, SYSTEM_PROMPT } from "../investigate/prompt.ts";
import { RunQuerySchema, TOOLS } from "../investigate/protocol.ts";
import type { RunView } from "../investigate/view.ts";

export const MODEL = "claude-opus-5-6";
/** Every query, its finding, the answer, and room for corrections. */
const MAX_TURNS = MAX_STEPS * 3;

const tools = TOOLS.map(({ name, description, schema }): Anthropic.Tool => {
  const { $schema: _, ...input_schema } = z.toJSONSchema(schema);
  return { name, description, input_schema: input_schema as Anthropic.Tool.InputSchema };
});

/** Live mode: the visitor's own key, sent from the browser straight to the Anthropic API. The SDK loads only here. */
export async function runLive(apiKey: string, question: string, workspace: Workspace, show: (view: RunView) => void, signal: AbortSignal): Promise<void> {
  let investigation: Investigation = { question, steps: [] };
  show({ investigation, status: "running" });
  try {
    const { default: Client } = await import("@anthropic-ai/sdk");
    const client = new Client({ apiKey, dangerouslyAllowBrowser: true });
    const messages: Anthropic.MessageParam[] = [{ role: "user", content: await firstMessage(question, workspace) }];

    for (let turn = 0; turn < MAX_TURNS && !investigation.answer; turn++) {
      const message = await client.messages
        .stream({ model: MODEL, max_tokens: 32000, output_config: { effort: "medium" }, cache_control: { type: "ephemeral" }, system: SYSTEM_PROMPT, tools, messages }, { signal })
        .finalMessage();
      if (message.stop_reason !== "tool_use") throw new Error(`The model stopped without an answer (${message.stop_reason}).`);
      messages.push({ role: "assistant", content: message.content });

      const results: Anthropic.ToolResultBlockParam[] = [];
      for (const block of message.content) {
        if (block.type !== "tool_use") continue;
        const query = RunQuerySchema.safeParse(block.input);
        if (block.name === "run_query" && query.success) show({ investigation, pending: query.data, status: "running" });
        try {
          const { state, reply } = await applyCall(investigation, block, workspace);
          investigation = state;
          results.push({ type: "tool_result", tool_use_id: block.id, content: reply });
        } catch (e) {
          if (!(e instanceof QueryError)) throw e;
          results.push({ type: "tool_result", tool_use_id: block.id, content: e.message, is_error: true });
        }
        show({ investigation, status: "running" });
      }
      messages.push({ role: "user", content: results });
    }
    if (!investigation.answer) throw new Error("The model did not reach an answer.");
    show({ investigation, status: "done" });
  } catch (e) {
    if (!signal.aborted) show({ investigation, status: "failed", error: e instanceof Error ? e.message : String(e) });
  }
}
