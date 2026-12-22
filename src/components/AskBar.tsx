import { useState } from "react";

export function AskBar({ onAsk }: { onAsk: (question: string) => void }) {
  const [question, setQuestion] = useState("");
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (question.trim()) onAsk(question.trim());
      }}
    >
      <input id="ask" aria-label="Your question" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask your own question about this shop" className="min-w-0 flex-1 rounded-lg bg-white px-4 py-3 text-lg text-ink placeholder:text-soft" />
      <button className="rounded-lg border border-pale/60 px-5 text-lg font-medium hover:bg-pine-light">Ask</button>
    </form>
  );
}
