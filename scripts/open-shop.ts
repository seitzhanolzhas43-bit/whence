import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import initSqlJs from "sql.js";
import { lock, runQuery } from "../src/data/engine.ts";
import type { Workspace } from "../src/data/workspace.ts";
import { SHOP_TITLE } from "../src/examples/shop.ts";
import { DATABASE_FILE } from "./shop.ts";

/** The example database in Node, through the same engine the browser uses. */
export async function openShop(): Promise<Workspace> {
  const SQL = await initSqlJs();
  const db = new SQL.Database(gunzipSync(readFileSync(DATABASE_FILE)));
  lock(db);
  return { title: SHOP_TITLE, query: async (sql) => runQuery(db, sql) };
}
