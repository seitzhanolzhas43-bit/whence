import type { Investigation } from "./investigation.ts";

/** What the investigation screen shows at one moment, for replays and live runs alike. */
export interface RunView {
  investigation: Investigation;
  /** The query being written or running right now. */
  pending?: { question: string; sql: string };
  status: "running" | "done" | "failed";
  error?: string;
}
