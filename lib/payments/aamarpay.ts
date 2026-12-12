import "server-only";
import { evaluateAamarpay, type VerifyResult } from "./verify";

// aamarPay adapter. Endpoints: Sandbox https://sandbox.aamarpay.com/jsonpost.php,
// Live https://secure.aamarpay.com/jsonpost.php (per aamarPay docs).
// ⚠ The transaction-check URL/fields below follow aamarPay's published API but could NOT be
// exercised in the build environment (no credentials/network). Test with sandbox keys first
// (see docs/07-PAYMENT-GO-LIVE.md) before accepting real money.

const base = () => (process.env.AAMARPAY_SANDBOX === "false" ? "https://secure.aamarpay.com" : "https://sandbox.aamarpay.com");
const creds = () => {
  const store_id = process.env.AAMARPAY_STORE_ID, signature_key = process.env.AAMARPAY_SIGNATURE_KEY;
  if (!store_id || !signature_key) throw new Error("AAMARPAY_STORE_ID / AAMARPAY_SIGNATURE_KEY not configured");
  return { store_id, signature_key };
};

export type InitInput = { orderNo: string; amount: number; name: string; email: string; phone: string; desc: string; siteUrl: string };

export async function initPayment(i: InitInput): Promise<{ paymentUrl: string }> {
  const res = await fetch(`${base()}/jsonpost.php`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...creds(),
      tran_id: i.orderNo,
      amount: i.amount.toFixed(2),
      currency: "BDT",
      desc: i.desc,
      cus_name: i.name, cus_email: i.email, cus_phone: i.phone,
      cus_add1: "Dhaka", cus_city: "Dhaka", cus_country: "Bangladesh",
      success_url: `${i.siteUrl}/api/pay/aamarpay/callback?r=success`,
      fail_url: `${i.siteUrl}/api/pay/aamarpay/callback?r=fail`,
      cancel_url: `${i.siteUrl}/api/pay/aamarpay/callback?r=cancel`,
      type: "json",
    }),
  });
  const data = (await res.json().catch(() => ({}))) as { payment_url?: string };
  if (!res.ok || !data.payment_url) throw new Error(`aamarPay init failed (${res.status}): ${JSON.stringify(data).slice(0, 200)}`);
  return { paymentUrl: data.payment_url };
}

/** Server-to-server transaction check; then strict evaluation of the response. */
export async function verifyPayment(orderNo: string, expectedAmount: number): Promise<{ result: VerifyResult; raw: Record<string, unknown> | null }> {
  const { store_id, signature_key } = creds();
  const url = `${base()}/api/v1/trxcheck/request.php?request_id=${encodeURIComponent(orderNo)}&store_id=${encodeURIComponent(store_id)}&signature_key=${encodeURIComponent(signature_key)}&type=json`;
  const res = await fetch(url, { cache: "no-store" });
  const raw = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) return { result: { ok: false, reason: `verify HTTP ${res.status}` }, raw };
  return { result: evaluateAamarpay(raw, { orderNo, amount: expectedAmount }), raw };
}
