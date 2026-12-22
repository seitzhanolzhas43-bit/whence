import type { Workspace } from "../data/workspace.ts";
import { InvestigationPage } from "../components/InvestigationPage.tsx";
import type { Step } from "../investigate/investigation.ts";
import type { ExampleRun } from "./run.ts";
import { useReplay } from "./useReplay.ts";

interface Props {
  run: ExampleRun;
  workspace: Workspace;
  seen: boolean;
  onSeen: () => void;
  onAsk: (question: string) => void;
  onPin: (step: Step) => void;
  isPinned: (step: Step) => boolean;
}

export function ExamplePage({ run, workspace, seen, onSeen, ...rest }: Props) {
  const { view, skip, replay } = useReplay(run, workspace, seen, onSeen);
  const button = "rounded-lg border border-pale/50 px-3.5 py-1.5 text-[15px] font-medium hover:bg-pine-light";
  return (
    <InvestigationPage
      view={view}
      workspace={workspace}
      origin="Example run: a recorded answer of a real AI model that was not told what to look for. The queries run again now, in your browser."
      controls={view.status === "running" ? <button onClick={skip} className={button}>Skip to the answer</button> : <button onClick={replay} className={button}>Replay</button>}
      {...rest}
    />
  );
}
