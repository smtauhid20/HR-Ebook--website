import "server-only";
import { db } from "./db";
import { originOk } from "./security";

export function clientIp(req: Request): string {
  const f = req.headers.get("x-forwarded-for");
  return (f?.split(",")[0] || req.headers.get("x-real-ip") || "0.0.0.0").trim();
}

/** true = allowed. Fails OPEN only if DB is unreachable (logged), so outages don't block sales. */
export async function allow(key: string, limit: number, windowSec: number): Promise<boolean> {
  try {
    const { data, error } = await db().rpc("rate_limit_hit", { p_key: key, p_limit: limit, p_window_seconds: windowSec });
    if (error) throw error;
    return data === true;
  } catch (e) {
    console.error("rate-limit error", e);
    return true;
  }
}

export const sameOrigin = (req: Request) => originOk(req.headers.get("origin"), req.headers.get("host"));
