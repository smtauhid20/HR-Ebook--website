import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

/** Service-role client: SERVER ONLY. Bypasses RLS; key must never reach the browser. */
export function db(): SupabaseClient {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not configured");
  client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

export const dbConfigured = () => !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);

export async function logError(scope: string, err: unknown, meta?: Record<string, unknown>) {
  const e = err instanceof Error ? err : new Error(String(err));
  console.error(`[${scope}]`, e.message);
  try {
    if (dbConfigured()) await db().from("error_logs").insert({ scope, message: e.message, stack: e.stack?.slice(0, 2000), meta });
  } catch { /* never let logging crash the request */ }
}
