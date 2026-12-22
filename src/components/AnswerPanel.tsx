import type { Table } from "../data/workspace.ts";
import type { Reference } from "../investigate/references.ts";
import type { RunView } from "../investigate/view.ts";
import { FigureText, type OnCite } from "./FigureText.tsx";
import { VERDICTS } from "./StepCard.tsx";

interface Props {
  view: RunView;
  tables: Table[];
  cited: Reference | null;
  onCite: OnCite;
  onAsk: (question: string) => void;
}

export function AnswerPanel({ view, tables, cited, onCite, onAsk }: Props) {
  const { answer, steps } = view.investigation;
  const text = (value: string) => <FigureText text={value} tables={tables} cited={cited} onCite={onCite} />;

  if (!answer) {
    return (
      <section aria-live="polite" className="rounded-xl bg-mist p-5">
        <h2 className="text-lg font-semibold">{view.status === "failed" ? "The investigation stopped" : "Looking for the answer"}</h2>
        {view.error && <p role="alert" className="mt-2 break-words text-alert">{view.error}</p>}
        <ol className="mt-3 space-y-2.5">
          {steps.map((step, i) => (
            <li key={i} className="rise flex items-baseline justify-between gap-3 text-[15px]">
              <span className={step.finding?.verdict === "ruled_out" ? "text-soft line-through" : ""}>{step.question}</span>
              {step.finding && <span className={`shrink-0 rounded-md px-1.5 text-sm font-semibold ${step.finding.verdict === "clue" ? "bg-white" : VERDICTS[step.finding.verdict].style}`}>{VERDICTS[step.finding.verdict].label}</span>}
            </li>
          ))}
          {view.status === "running" && <li className="pulse text-[15px] text-soft">{view.pending ? view.pending.question : steps.length ? "Deciding what to check next" : "Reading the question"}</li>}
        </ol>
      </section>
    );
  }

  return (
    <section aria-live="polite" className="rise rounded-xl bg-mist p-5">
      <h2 className="text-[22px] font-bold leading-tight text-balance">{text(answer.headline)}</h2>
      {answer.key_figures.length > 0 && (
        <dl className="mt-4 space-y-2.5">
          {answer.key_figures.map((figure, i) => (
            <div key={i} className="flex flex-wrap items-baseline gap-x-2.5">
              <dt className={`font-bold leading-none ${i === 0 ? "text-4xl" : "text-2xl"}`}>{text(figure.value)}</dt>
              <dd className="min-w-0 flex-1 basis-40 text-[15px] leading-snug text-soft">{text(figure.label)}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="mt-4 leading-relaxed">{text(answer.explanation)}</p>
      {answer.actions.length > 0 && (
        <>
          <h3 className="mt-5 font-semibold">{answer.answerable ? "What to do" : "How to find out"}</h3>
          <ul className="mt-1.5 list-disc space-y-1.5 pl-5 leading-relaxed marker:text-leaf">{answer.actions.map((a, i) => <li key={i}>{text(a)}</li>)}</ul>
        </>
      )}
      <h3 className="mt-5 font-semibold">What this cannot tell you</h3>
      <p className="mt-1 leading-relaxed text-soft">{text(answer.caveat)}</p>
      {answer.follow_ups.length > 0 && (
        <>
          <h3 className="mt-5 font-semibold">Ask next</h3>
          <ul className="mt-1.5 space-y-1.5">
            {answer.follow_ups.map((q) => (
              <li key={q}><button onClick={() => onAsk(q)} className="text-left font-medium text-leaf hover:underline">{q}</button></li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
