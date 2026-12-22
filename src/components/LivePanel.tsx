import { useState } from "react";
import { openWorkspace } from "../data/browser.ts";
import type { Workspace } from "../data/workspace.ts";
import { Dialog } from "./Dialog.tsx";

const KEY_STORAGE = "whence.anthropicApiKey";

interface Props {
  shop: Workspace;
  question: string;
  /** The own file loaded earlier, if any. */
  ownData: Workspace | null;
  startWithOwnData: boolean;
  onOwnData: (workspace: Workspace) => void;
  onRun: (apiKey: string, question: string, workspace: Workspace) => void;
  onClose: () => void;
}

export function LivePanel({ shop, question: initial, ownData, startWithOwnData, onOwnData, onRun, onClose }: Props) {
  const [apiKey, setApiKey] = useState(() => localStorage.getItem(KEY_STORAGE) ?? "");
  const [question, setQuestion] = useState(initial);
  const [source, setSource] = useState<"shop" | "own">(startWithOwnData ? "own" : "shop");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const workspace = source === "shop" ? shop : ownData;

  const saveKey = (value: string) => {
    setApiKey(value);
    if (value) localStorage.setItem(KEY_STORAGE, value);
    else localStorage.removeItem(KEY_STORAGE);
  };
  const load = async (file: File) => {
    setLoading(true);
    setError(null);
    try {
      onOwnData(await openWorkspace(`${file.name}, one table called data`, { kind: "csv", text: await file.text() }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setLoading(false);
  };

  const choice = "flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 has-checked:border-leaf has-checked:bg-mist";
  return (
    <Dialog title="Ask your own question" onClose={onClose}>
      <form
        className="space-y-5 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          onRun(apiKey.trim(), question.trim(), workspace!);
        }}
      >
        <div>
          <label htmlFor="question" className="font-medium">Question</label>
          <textarea id="question" rows={2} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder={source === "shop" ? "Which products should we stop selling?" : "What changed most since last month?"} className="mt-1 w-full rounded-lg border border-line px-3 py-2" />
        </div>
        <fieldset>
          <legend className="font-medium">Data</legend>
          <div className="mt-1 grid gap-2 sm:grid-cols-2">
            <label className={`${choice} border-line`}>
              <input type="radio" name="source" checked={source === "shop"} onChange={() => setSource("shop")} className="mt-1 accent-leaf" />
              <span>The example shop<span className="block text-sm text-soft">43,351 orders of Larkmoor Outdoor</span></span>
            </label>
            <label className={`${choice} border-line`}>
              <input type="radio" name="source" checked={source === "own"} onChange={() => setSource("own")} className="mt-1 accent-leaf" />
              <span className="min-w-0">Your CSV file<span className="block truncate text-sm text-soft">{ownData ? ownData.title.split(",")[0] : "Any table with a header line"}</span></span>
            </label>
          </div>
          {source === "own" && (
            <div className="mt-2">
              <input id="file" aria-label="CSV file" type="file" accept=".csv,.tsv,text/csv" onChange={(e) => e.target.files?.[0] && load(e.target.files[0])} className="w-full rounded-lg border border-dashed border-soft p-3 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-pine file:px-3 file:py-1.5 file:font-medium file:text-white" />
              <p className="mt-1 text-sm text-soft">{loading ? "Loading the file" : "The file stays in your browser. The model sees column names, a few example values and the results of its queries."}</p>
            </div>
          )}
        </fieldset>
        <div>
          <label htmlFor="api-key" className="font-medium">Your Anthropic API key</label>
          <div className="mt-1 flex gap-2">
            <input id="api-key" type="password" autoComplete="off" value={apiKey} onChange={(e) => saveKey(e.target.value)} placeholder="sk-ant-..." className="min-w-0 flex-1 rounded-lg border border-line px-3 py-2 font-mono text-sm" />
            {apiKey && <button type="button" onClick={() => saveKey("")} className="shrink-0 rounded-lg border border-line px-3 text-sm hover:bg-mist">Forget key</button>}
          </div>
          <p className="mt-1 text-sm text-soft">Kept only in this browser and sent only to api.anthropic.com. The run uses your own API credits.</p>
        </div>
        {error && <p role="alert" className="text-alert">{error}</p>}
        <div className="flex flex-wrap items-center gap-4">
          <button disabled={!apiKey.trim() || !question.trim() || !workspace || loading} className="rounded-lg bg-pine px-5 py-2.5 font-medium text-white hover:bg-pine-light disabled:cursor-not-allowed disabled:bg-pale">Investigate</button>
          <span className="text-sm text-soft">No key? The five example questions work without one.</span>
        </div>
      </form>
    </Dialog>
  );
}
