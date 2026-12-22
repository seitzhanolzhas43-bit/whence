import { useEffect, useRef, useState } from "react";
import type { Workspace } from "../data/workspace.ts";
import { applyCall, type Investigation } from "../investigate/investigation.ts";
import { RunQuerySchema } from "../investigate/protocol.ts";
import type { RunView } from "../investigate/view.ts";
import type { ExampleRun } from "./run.ts";

const WRITING_MS = 800;
const LOOK_MS = { run_query: 900, record_finding: 650 } as Record<string, number>;

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(timer), resolve()));
  });

/** The state after every recorded call. The queries start running at once, ahead of the animation. */
function rerun(run: ExampleRun, workspace: Workspace): Promise<Investigation>[] {
  let state: Promise<Investigation> = Promise.resolve({ question: run.question, steps: [] });
  return run.calls.map((call) => (state = state.then(async (s) => (await applyCall(s, call, workspace)).state)));
}

export function useReplay(run: ExampleRun, workspace: Workspace, seen: boolean, onSeen: () => void) {
  const [view, setView] = useState<RunView>({ investigation: { question: run.question, steps: [] }, status: "running" });
  const [round, setRound] = useState(0);
  const skip = useRef(() => {});

  useEffect(() => {
    let current = true;
    const animation = new AbortController();
    skip.current = () => animation.abort();
    if ((seen && round === 0) || matchMedia("(prefers-reduced-motion: reduce)").matches) animation.abort();
    const show = (next: RunView) => current && setView(next);

    const play = async () => {
      const states = rerun(run, workspace);
      let investigation: Investigation = { question: run.question, steps: [] };
      show({ investigation, status: "running" });
      for (const [i, call] of run.calls.entries()) {
        if (!animation.signal.aborted && call.name === "run_query") {
          const { question, sql } = RunQuerySchema.parse(call.input);
          show({ investigation, pending: { question, sql }, status: "running" });
          await wait(WRITING_MS, animation.signal);
        }
        investigation = await states[i];
        if (animation.signal.aborted) continue;
        show({ investigation, status: "running" });
        await wait(LOOK_MS[call.name] ?? 0, animation.signal);
      }
      show({ investigation, status: "done" });
      if (current) onSeen();
    };
    play().catch((e) => show({ investigation: { question: run.question, steps: [] }, status: "failed", error: String(e) }));
    return () => {
      current = false;
      animation.abort();
    };
    // "seen" only matters when the screen opens.
  }, [run, workspace, round]);

  return { view, skip: () => skip.current(), replay: () => setRound((r) => r + 1) };
}
