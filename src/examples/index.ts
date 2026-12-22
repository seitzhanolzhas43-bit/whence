import customers from "./runs/customers.json";
import delivery from "./runs/delivery.json";
import discounts from "./runs/discounts.json";
import march from "./runs/march.json";
import reorder from "./runs/reorder.json";
import { openWorkspace } from "../data/browser.ts";
import type { Workspace } from "../data/workspace.ts";
import type { ExampleId } from "./questions.ts";
import type { ExampleRun } from "./run.ts";
import { SHOP_TITLE } from "./shop.ts";

export const RUNS: Record<ExampleId, ExampleRun> = { march, customers, reorder, discounts, delivery };

export async function openShop(): Promise<Workspace> {
  const response = await fetch("./data/larkmoor.sqlite.packed");
  if (!response.ok) throw new Error(`The example database did not load (${response.status})`);
  const bytes = await new Response(response.body!.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  return openWorkspace(SHOP_TITLE, { kind: "sqlite", bytes: new Uint8Array(bytes) });
}
