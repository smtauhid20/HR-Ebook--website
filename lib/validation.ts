// Pure input validation (shared by API routes; unit-tested).
export type OrderInput = { fullName: string; mobile: string; email: string; method: string; trxId: string };

export const MANUAL_METHODS = ["bkash", "nagad", "rocket"] as const;
export const AUTO_METHODS = ["card", "bkash_auto", "nagad_auto"] as const;

export function normalizeMobile(m: string): string {
  const d = m.replace(/[\s-]/g, "");
  return d.replace(/^\+?88/, "");
}

export function validateOrder(raw: unknown):
  | { ok: true; value: OrderInput & { mode: "manual" | "automatic" } }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "অবৈধ অনুরোধ।" };
  const r = raw as Record<string, unknown>;
  const s = (k: string) => (typeof r[k] === "string" ? (r[k] as string).trim() : "");
  const fullName = s("fullName").replace(/\s+/g, " ");
  const mobile = normalizeMobile(s("mobile"));
  const email = s("email").toLowerCase();
  const method = s("method");
  const trxId = s("trxId").toUpperCase();

  if (fullName.length < 3 || fullName.length > 80) return { ok: false, error: "সঠিক নাম লিখুন।" };
  if (!/^01[3-9]\d{8}$/.test(mobile)) return { ok: false, error: "সঠিক মোবাইল নম্বর দিন।" };
  if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, error: "সঠিক ইমেইল দিন।" };

  const manual = (MANUAL_METHODS as readonly string[]).includes(method);
  const auto = (AUTO_METHODS as readonly string[]).includes(method);
  if (!manual && !auto) return { ok: false, error: "পেমেন্ট মেথড নির্বাচন করুন।" };
  if (manual && !/^[A-Z0-9]{6,20}$/.test(trxId)) return { ok: false, error: "সঠিক Transaction ID দিন।" };

  return { ok: true, value: { fullName, mobile, email, method, trxId: manual ? trxId : "", mode: manual ? "manual" : "automatic" } };
}
