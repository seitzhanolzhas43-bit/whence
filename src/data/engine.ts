import type { Database } from "sql.js";
import { QueryError, type Cell, type Table } from "./workspace.ts";

const ROW_LIMIT = 1000;

/** Runs one read-only statement. The browser calls it inside a worker, the scripts call it directly. */
export function runQuery(db: Database, sql: string): Table {
  const statements = db.iterateStatements(sql);
  try {
    const first = statements.next();
    if (first.done) throw new QueryError("The query is empty.");
    const columns = first.value.getColumnNames();
    if (!columns.length) throw new QueryError("The statement returns no columns. Send one SELECT.");
    const repeated = columns.find((c, i) => columns.indexOf(c) !== i);
    if (repeated) throw new QueryError(`Two columns are called "${repeated}". Give every column its own name.`);
    const rows: Cell[][] = [];
    let truncated = false;
    while (first.value.step()) {
      if (rows.length === ROW_LIMIT) {
        truncated = true;
        break;
      }
      rows.push(first.value.get().map((v) => (v instanceof Uint8Array ? "(binary)" : v)));
    }
    if (!statements.next().done) throw new QueryError("Send one statement at a time.");
    return { columns, rows, truncated };
  } catch (e) {
    throw e instanceof QueryError ? e : new QueryError(e instanceof Error ? e.message : String(e));
  }
}

export function lock(db: Database) {
  db.run("PRAGMA query_only = ON");
}
