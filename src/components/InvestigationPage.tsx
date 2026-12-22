import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Workspace } from "../data/workspace.ts";
import type { Step } from "../investigate/investigation.ts";
import type { Reference } from "../investigate/references.ts";
import type { RunView } from "../investigate/view.ts";
import { AnswerPanel } from "./AnswerPanel.tsx";
import { PendingStep, StepCard } from "./StepCard.tsx";

interface Props {
  view: RunView;
  workspace: Workspace;
  /** Where the answer comes from: a recorded example or a live run. */
  origin: string;
  controls: ReactNode;
  onAsk: (question: string) => void;
  onPin?: (step: Step) => void;
  isPinned: (step: Step) => boolean;
}

export function InvestigationPage({ view, workspace, origin, controls, onAsk, onPin, isPinned }: Props) {
  const { steps, question } = view.investigation;
  const [cited, setCited] = useState<Reference | null>(null);
  const tail = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const tables = steps.map((s) => s.table);

  // Follows the work down the page until the visitor scrolls on their own.
  useEffect(() => {
    const stop = () => (following.current = false);
    addEventListener("wheel", stop, { passive: true });
    addEventListener("touchmove", stop, { passive: true });
    return () => {
      removeEventListener("wheel", stop);
      removeEventListener("touchmove", stop);
    };
  }, []);
  const findings = steps.filter((s) => s.finding).length;
  useEffect(() => {
    if (view.status !== "running" || !following.current || (!steps.length && !view.pending)) return;
    tail.current!.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [view.status, view.pending, steps.length, findings]);

  return (
    <main>
      <div className="on-pine bg-pine text-white">
        <div className="mx-auto max-w-[1280px] px-4 pb-6 pt-5 sm:px-6">
          <a href="#/" className="text-[15px] font-medium text-pale hover:text-white hover:underline">Back to the dashboard</a>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
            <h1 className="text-3xl font-bold leading-tight text-balance sm:text-4xl">{question}</h1>
            <div className="flex gap-2">{controls}</div>
          </div>
          <p className="mt-2 max-w-3xl text-[15px] text-pale">{origin}</p>
        </div>
      </div>
      <div className="mx-auto grid max-w-[1280px] gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="min-w-0 space-y-4">
          {steps.map((step, i) => (
            <StepCard key={i} number={i + 1} step={step} tables={tables} workspace={workspace} cited={cited} onCite={setCited} onPin={onPin} pinned={isPinned(step)} />
          ))}
          {view.pending && <PendingStep number={steps.length + 1} {...view.pending} />}
          <div ref={tail} className="h-px scroll-mb-6" />
        </div>
        <aside className={view.investigation.answer ? "order-first lg:order-none" : ""}>
          <div className="lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto lg:rounded-xl">
            <AnswerPanel view={view} tables={tables} cited={cited} onCite={(r) => setCited({ ...r })} onAsk={onAsk} />
          </div>
        </aside>
      </div>
    </main>
  );
}
