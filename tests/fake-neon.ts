// A tiny in-memory stand-in for Neon that understands only the statements lib/admin-data.ts issues.
// Every read yields to the event loop first so concurrent callers genuinely interleave.
type Row = { payload: unknown; version: number };
export function createFakeNeon() {
  let row: Row | null = null;
  const state = { updates: 0, conflicts: 0, events: [] as { source: unknown; level: unknown; message: unknown; ref: unknown }[] };
  const sql = async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join("?").replace(/\s+/g, " ").trim();
    await new Promise((resolve) => setTimeout(resolve, Math.random() * 4));
    if (/^(CREATE|ALTER|DELETE)/i.test(text)) return [];
    if (/^INSERT INTO eldivan_events/i.test(text)) { state.events.push({ source: values[0], level: values[1], message: values[2], ref: values[3] }); return []; }
    if (/^SELECT payload, version FROM eldivan_app_store/i.test(text)) return row ? [{ payload: JSON.parse(JSON.stringify(row.payload)), version: row.version }] : [];
    if (/^INSERT INTO eldivan_app_store/i.test(text)) { row ||= { payload: JSON.parse(String(values[0])), version: 0 }; return []; }
    if (/^UPDATE eldivan_app_store SET payload = \?::jsonb, version = version \+ 1/i.test(text)) {
      const [payload, expected] = values as [string, number];
      if (!row || row.version !== expected) { state.conflicts++; return []; }
      row = { payload: JSON.parse(payload), version: row.version + 1 }; state.updates++;
      return [{ version: row.version }];
    }
    throw new Error(`FakeNeon: unsupported statement: ${text}`);
  };
  return { neon: () => sql, state };
}
