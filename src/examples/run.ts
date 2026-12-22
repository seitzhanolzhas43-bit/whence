import type { ToolCall } from "../investigate/protocol.ts";

/** A recorded investigation: the model's tool calls, without results. The queries run again on every replay. */
export interface ExampleRun {
  meta: { model: string; recordedAt: string };
  question: string;
  calls: ToolCall[];
  /** Calls the app sent back for correction, for example for a figure typed by hand. */
  rejected: number;
}
