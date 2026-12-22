export type Cell = string | number | null;
export interface Table {
  columns: string[];
  rows: Cell[][];
  /** True when the query had more rows than the app keeps. */
  truncated: boolean;
}

/** A problem with a query or a tool call. The model gets the message and corrects itself; a person sees it under the query. */
export class QueryError extends Error {}

/** One read-only SQLite database. */
export interface Workspace {
  title: string;
  query(sql: string): Promise<Table>;
}

/** The CREATE TABLE statements. SQLite keeps the comments in them, so they double as the data dictionary. */
export async function readSchema(workspace: Workspace): Promise<string> {
  const { rows } = await workspace.query("SELECT sql FROM sqlite_master WHERE type = 'table' AND sql IS NOT NULL");
  return rows.map(([sql]) => `${sql};`).join("\n");
}
