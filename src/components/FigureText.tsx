import type { Table } from "../data/workspace.ts";
import { parseText, type Reference } from "../investigate/references.ts";

export type OnCite = (reference: Reference) => void;
export const sameCell = (a: Reference | null, b: Reference) => a?.step === b.step && a.row === b.row && a.column === b.column;

/** Text from the model with every figure filled in from its query result and linked to it. */
export function FigureText({ text, tables, cited, onCite }: { text: string; tables: Table[]; cited: Reference | null; onCite: OnCite }) {
  return parseText(text, tables).map((segment, i) =>
    segment.kind === "text" ? (
      segment.text
    ) : (
      // A span, not a button: a button is one box and would push the comma after it to the next line.
      <span
        key={i}
        role="button"
        tabIndex={0}
        className={segment.reference.format === "text" ? "name" : "figure"}
        aria-pressed={sameCell(cited, segment.reference)}
        title={`From step ${segment.reference.step}, row ${segment.reference.row}. Click to see it`}
        onClick={() => onCite(segment.reference)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          onCite(segment.reference);
        }}
      >
        {segment.text}
      </span>
    ),
  );
}
