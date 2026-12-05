import "server-only";
import { after } from "next/server";

/**
 * Runs work after the HTTP response is sent (so webhooks answer fast), or right away when there is no request
 * in progress (cron jobs, scripts, tests). Errors are logged by the task itself; this never throws.
 */
export async function runInBackground(task: () => Promise<unknown>) {
  const safe = () => task().catch((error) => console.error("[segundo-plano]", error));
  try { after(safe); } catch { await safe(); }
}
