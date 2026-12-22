import { QueryError, type Table, type Workspace } from "./workspace.ts";
import type { Request, Response, Source } from "./worker.ts";

const TIME_LIMIT = 30_000;

/** The database lives in a worker, so a heavy query never freezes the page and can be stopped. */
export async function openWorkspace(title: string, source: Source): Promise<Workspace> {
  let session = start(source);
  await session.ready;
  let queue: Promise<unknown> = Promise.resolve();

  const run = async (sql: string): Promise<Table> => {
    await session.ready;
    let timer = 0;
    const limit = new Promise<never>((_, reject) => {
      timer = window.setTimeout(() => {
        session.worker.terminate();
        session = start(source);
        reject(new QueryError(`The query ran longer than ${TIME_LIMIT / 1000} seconds and was stopped. Make it simpler.`));
      }, TIME_LIMIT);
    });
    try {
      return await Promise.race([session.send({ sql }) as Promise<Table>, limit]);
    } finally {
      clearTimeout(timer);
    }
  };
  return {
    title,
    query(sql) {
      const result = queue.then(() => run(sql));
      queue = result.catch(() => {}); // the caller handles the error; the next query still runs
      return result;
    },
  };
}

function start(source: Source) {
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  const waiting = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();
  let next = 1;
  worker.onmessage = ({ data }: MessageEvent<Response>) => {
    const { resolve, reject } = waiting.get(data.id)!;
    waiting.delete(data.id);
    if ("error" in data) reject(new QueryError(data.error));
    else resolve(data.result);
  };
  worker.onerror = (e) => {
    for (const { reject } of waiting.values()) reject(new Error(`The database worker failed: ${e.message}`));
    waiting.clear();
  };
  const send = (message: { open: Source } | { sql: string }) =>
    new Promise<unknown>((resolve, reject) => {
      const id = next++;
      waiting.set(id, { resolve, reject });
      worker.postMessage({ id, ...message } satisfies Request);
    });
  return { worker, send, ready: send({ open: source }) };
}
