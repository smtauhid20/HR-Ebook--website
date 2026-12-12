import { NextResponse } from "next/server";
import { db, logError } from "@/lib/db";
import { verifyPayment } from "@/lib/payments/aamarpay";
import { fulfilOrder } from "@/lib/fulfil";

// Used for BOTH the customer's browser return AND gateway server notifications.
// We never trust the posted fields: the order number is only a lookup key; success is
// decided by a server-to-server check with the gateway + amount match (atomic in SQL).
async function handle(req: Request) {
  const url = new URL(req.url);
  let fields: Record<string, string> = {};
  if (req.method === "POST") {
    try {
      const ct = req.headers.get("content-type") || "";
      if (ct.includes("application/json")) fields = await req.json();
      else fields = Object.fromEntries([...(await req.formData()).entries()].map(([k, v]) => [k, String(v)]));
    } catch { /* ignore body parse errors */ }
  }
  const orderNo = (fields.mer_txnid || url.searchParams.get("mer_txnid") || "").trim();
  const back = (no: string, s: string) => NextResponse.redirect(new URL(`/order/${encodeURIComponent(no)}?s=${s}`, req.url), 303);
  if (!/^EB-\d{4}-\d+$/.test(orderNo)) return NextResponse.redirect(new URL("/", req.url), 303);

  try {
    const { data: order } = await db().from("orders").select("id, amount, status").eq("order_no", orderNo).single();
    if (!order) return NextResponse.redirect(new URL("/", req.url), 303);

    // audit trail of every callback (unique event id => replays are visible, never double-processed)
    const eventId = fields.pg_txnid || `${orderNo}:${url.searchParams.get("r")}:${Date.now()}`;
    await db().from("payment_events").upsert(
      { gateway: "aamarpay", event_id: eventId, order_id: order.id, payload: fields, signature_ok: null },
      { onConflict: "gateway,event_id", ignoreDuplicates: true });

    if (order.status === "paid" || order.status === "completed") return back(orderNo, "ok");

    const { result, raw } = await verifyPayment(orderNo, Number(order.amount));
    if (!result.ok) {
      await db().from("payments").update({ raw_response: raw }).eq("order_id", order.id).eq("state", "initiated");
      return back(orderNo, url.searchParams.get("r") === "cancel" ? "cancel" : "failed");
    }
    const { data: status } = await db().rpc("mark_order_paid", {
      p_order: order.id, p_gateway: "aamarpay", p_gateway_txn: result.txnId, p_amount: result.amount, p_raw: raw,
    });
    if (status === "OK" || status === "ALREADY") {
      await fulfilOrder(order.id); // idempotent: safe even if called twice
      return back(orderNo, "ok");
    }
    await logError("pay.callback", new Error(`mark_order_paid => ${status}`), { orderNo });
    return back(orderNo, "review");
  } catch (e) {
    await logError("pay.callback", e, { orderNo });
    return back(orderNo, "review");
  }
}
export { handle as GET, handle as POST };
