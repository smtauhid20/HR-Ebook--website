import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
import { roleAtLeast, signSession, verifySession, originOk, type Role, type Session } from "./security";
import { verifyPassword } from "./password";

export const COOKIE = "admin_session";
const TTL = 8 * 3600; // 8 hours
const secret = () => process.env.SESSION_SECRET || "";

export async function getSession(): Promise<Session | null> {
  return verifySession((await cookies()).get(COOKIE)?.value, secret());
}

/** Gate for every admin page & server action. Re-checks the account is still active. */
export async function requireRole(min: Role): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/admin/login");
  if (!roleAtLeast(s.role, min)) redirect("/admin/dashboard?denied=1");
  const { data } = await db().from("admin_users").select("is_active, role").eq("id", s.sub).maybeSingle();
  if (!data?.is_active) redirect("/admin/login");
  return { ...s, role: data.role as Role }; // role from DB, not only from cookie
}

/** CSRF: server actions are also Origin-checked here (defence in depth). */
export async function assertSameOrigin() {
  const h = await headers();
  if (!originOk(h.get("origin"), h.get("host"))) throw new Error("CSRF check failed");
}

export async function login(email: string, password: string, ip: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const generic = { ok: false as const, error: "ইমেইল বা পাসওয়ার্ড সঠিক নয়।" };
  const { data: rl } = await db().rpc("rate_limit_hit", { p_key: `login:${ip}`, p_limit: 10, p_window_seconds: 900 });
  if (rl === false) return { ok: false, error: "অনেকবার চেষ্টা হয়েছে। ১৫ মিনিট পরে আবার চেষ্টা করুন।" };

  const { data: u } = await db().from("admin_users").select("*").eq("email", email.trim().toLowerCase()).maybeSingle();
  if (!u || !u.is_active) { await verifyPassword(password, "scrypt$16384$AAAAAAAAAAAAAAAAAAAAAA==$AAAA"); return generic; } // equalise timing
  if (u.locked_until && new Date(u.locked_until) > new Date()) return { ok: false, error: "অ্যাকাউন্ট সাময়িকভাবে লক। পরে চেষ্টা করুন।" };

  if (!(await verifyPassword(password, u.password_hash))) {
    await db().rpc("admin_login_failed", { p_id: u.id });
    return generic;
  }
  await db().rpc("admin_login_ok", { p_id: u.id });
  const token = await signSession({ sub: u.id, email: u.email, role: u.role, exp: Math.floor(Date.now() / 1000) + TTL }, secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: TTL,
  });
  return { ok: true };
}

export async function logout() {
  (await cookies()).delete(COOKIE);
}
