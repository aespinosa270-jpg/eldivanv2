// Stand-in for Neon's HTTP driver backed by PGlite (real Postgres compiled to WASM, in memory),
// so the storage SQL is exercised against genuine Postgres semantics. Supports the three call shapes
// lib code uses: sql`…` tagged templates, sql.query(text, params) and sql.transaction([...]).
// Each query yields to the event loop first so concurrent callers genuinely interleave.
import { PGlite } from "@electric-sql/pglite";

let shared: PGlite | null = null;
type Lazy = PromiseLike<Record<string, unknown>[]> & { text: string; params: unknown[] };

export function createFakeNeon() {
  const state = { conflicts: 0, transactions: 0, events: [] as { source: unknown; level: unknown; message: unknown; ref: unknown }[] };
  shared ||= new PGlite();
  const db = shared;
  const ready = db.exec("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;");
  const jitter = () => new Promise((resolve) => setTimeout(resolve, Math.random() * 4));
  const track = (text: string, params: unknown[]) => {
    if (/^\s*INSERT INTO eldivan_events/i.test(text)) state.events.push({ source: params[0], level: params[1], message: params[2], ref: params[3] });
  };
  const fail = (error: unknown) => { if (String((error as Error)?.message).includes("eldivan_conflict")) state.conflicts++; throw error; };

  const lazy = (text: string, params: unknown[]): Lazy => ({
    text, params,
    then(resolve, reject) {
      return (async () => {
        await ready; await jitter(); track(text, params);
        try { return (await db.query<Record<string, unknown>>(text, params)).rows; } catch (error) { return fail(error); }
      })().then(resolve, reject);
    },
  });
  const sql = ((strings: TemplateStringsArray, ...values: unknown[]) => lazy(strings.reduce((text, part, i) => text + (i ? `$${i}` : "") + part, ""), values)) as unknown as {
    (strings: TemplateStringsArray, ...values: unknown[]): Lazy;
    query: (text: string, params?: unknown[]) => Lazy;
    transaction: (queries: Lazy[]) => Promise<Record<string, unknown>[][]>;
  };
  sql.query = (text, params = []) => lazy(text, params);
  sql.transaction = async (queries) => {
    await ready; await jitter(); state.transactions++;
    try {
      return await db.transaction(async (tx) => {
        const results: Record<string, unknown>[][] = [];
        for (const query of queries) { track(query.text, query.params); results.push((await tx.query<Record<string, unknown>>(query.text, query.params)).rows); }
        return results;
      });
    } catch (error) { return fail(error); }
  };
  return { neon: () => sql, state, db };
}
