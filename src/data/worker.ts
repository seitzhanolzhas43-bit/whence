import initSqlJs, { type Database } from "sql.js";
import wasmUrl from "sql.js/dist/sql-wasm-browser.wasm?url";
import { importCsv } from "./csv.ts";
import { lock, runQuery } from "./engine.ts";

export type Source = { kind: "sqlite"; bytes: Uint8Array } | { kind: "csv"; text: string };
export type Request = { id: number; open: Source } | { id: number; sql: string };
export type Response = { id: number; result: unknown } | { id: number; error: string };

let db: Database;

async function open(source: Source) {
  const SQL = await initSqlJs({ locateFile: () => wasmUrl });
  db = source.kind === "sqlite" ? new SQL.Database(source.bytes) : new SQL.Database();
  if (source.kind === "csv") importCsv(db, source.text);
  lock(db);
}

self.onmessage = async ({ data }: MessageEvent<Request>) => {
  let response: Response;
  try {
    response = { id: data.id, result: "open" in data ? await open(data.open) : runQuery(db, data.sql) };
  } catch (e) {
    response = { id: data.id, error: e instanceof Error ? e.message : String(e) };
  }
  self.postMessage(response);
};
