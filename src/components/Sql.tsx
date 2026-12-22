import type { ReactNode } from "react";

const TOKENS = /(--[^\n]*)|('(?:[^']|'')*')|\b(\d+(?:\.\d+)?)\b|\b(WITH|RECURSIVE|SELECT|FROM|JOIN|LEFT|INNER|CROSS|ON|USING|WHERE|GROUP|ORDER|PARTITION|BY|HAVING|LIMIT|UNION|ALL|AS|AND|OR|NOT|IN|IS|NULL|CASE|WHEN|THEN|ELSE|END|DISTINCT|OVER|BETWEEN|LIKE|EXISTS|DESC|ASC|VALUES|SUM|COUNT|AVG|MIN|MAX|ROUND|SUBSTR|JULIANDAY|DATE|COALESCE|CAST|ROWS|PRECEDING|CURRENT|ROW|LAG|LEAD|ROW_NUMBER|FILTER|MATERIALIZED)\b/gi;

export function highlightSql(sql: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  for (const match of sql.matchAll(TOKENS)) {
    nodes.push(sql.slice(last, match.index));
    const kind = match[1] ? "comment" : match[2] ? "string" : match[3] ? "number" : "keyword";
    nodes.push(<span key={match.index} className={`sql-${kind}`}>{match[0]}</span>);
    last = match.index + match[0].length;
  }
  nodes.push(sql.slice(last));
  return nodes;
}

/** A textarea laid over its highlighted copy. */
export function SqlEditor({ value, onChange, onRun, label }: { value: string; onChange: (sql: string) => void; onRun: () => void; label: string }) {
  return (
    <div className="max-h-80 overflow-auto rounded-lg border border-line bg-mist focus-within:border-leaf">
      <div className="relative w-max min-w-full">
        <pre aria-hidden className="sql p-3 pb-6">{highlightSql(value)}</pre>
        <textarea
          aria-label={label}
          value={value}
          spellCheck={false}
          wrap="off"
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              onRun();
            }
          }}
          className="sql absolute inset-0 h-full w-full resize-none overflow-hidden bg-transparent p-3 text-transparent caret-ink outline-none"
        />
      </div>
    </div>
  );
}
