// Pure decision logic for "is this payment really successful?" — unit-tested.
// The browser redirect / success URL is NEVER trusted; only the gateway's
// server-to-server verification response is evaluated here.

export type VerifyResult =
  | { ok: true; txnId: string; amount: number }
  | { ok: false; reason: string };

/** Expected shape of aamarPay's transaction-check JSON (field names per their docs; verify at go-live). */
export function evaluateAamarpay(
  resp: Record<string, unknown> | null,
  expected: { orderNo: string; amount: number },
): VerifyResult {
  if (!resp) return { ok: false, reason: "empty gateway response" };
  const status = String(resp.pay_status ?? resp.status ?? "").toLowerCase();
  if (status !== "successful") return { ok: false, reason: `gateway status: ${status || "unknown"}` };

  const merTxn = String(resp.mer_txnid ?? "");
  if (merTxn !== expected.orderNo) return { ok: false, reason: "order reference mismatch" };

  const amount = Number(resp.amount_original ?? resp.amount ?? resp.amount_currency);
  if (!Number.isFinite(amount)) return { ok: false, reason: "amount missing" };
  if (Math.abs(amount - expected.amount) > 0.001) return { ok: false, reason: `amount mismatch (${amount} vs ${expected.amount})` };

  const cur = String(resp.currency ?? resp.currency_merchant ?? "BDT").toUpperCase();
  if (cur !== "BDT") return { ok: false, reason: `currency ${cur}` };

  const txnId = String(resp.pg_txnid ?? resp.bank_txn ?? "");
  if (!txnId) return { ok: false, reason: "gateway txn id missing" };
  return { ok: true, txnId, amount };
}
