import "server-only";
import { db, logError } from "./db";
import { randomToken, sha256Hex } from "./security";
import { deliveryMail, receivedMail, rejectedMail, sendEmail, type MailCtx } from "./email";
import { taka } from "./pricing";

const TOKEN_DAYS = 7, MAX_DL = 5;
const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");

type EmailRow = { id: string; order_id: string; kind: "order_received" | "delivery" | "rejected" | "refund" | "resend"; to_email: string };

/** Send one already-CLAIMED email row. Never throws; result is recorded in email_logs. */
export async function processEmail(row: EmailRow): Promise<boolean> {
  try {
    const { data: o, error } = await db()
      .from("orders")
      .select("order_no, amount, reject_reason, customers(full_name), products(title)")
      .eq("id", row.order_id).single();
    if (error || !o) throw error ?? new Error("order not found");
    const cust = o.customers as unknown as { full_name: string };
    const prod = o.products as unknown as { title: string };
    const ctx: MailCtx = {
      site: process.env.SITE_NAME_FOR_EMAIL || "HR Beginner Guide",
      name: cust.full_name, orderNo: o.order_no, product: prod.title,
      amount: taka(Number(o.amount)), support: process.env.EMAIL_FROM || "support",
    };

    let mail: { subject: string; html: string };
    if (row.kind === "delivery" || row.kind === "resend") {
      // Fresh token per send; older tokens revoked => only the newest link works.
      const token = randomToken();
      await db().from("download_tokens").update({ revoked: true }).eq("order_id", row.order_id);
      const { error: te } = await db().from("download_tokens").insert({
        order_id: row.order_id,
        token_hash: await sha256Hex(token),
        expires_at: new Date(Date.now() + TOKEN_DAYS * 864e5).toISOString(),
        max_downloads: MAX_DL,
      });
      if (te) throw te;
      mail = deliveryMail({ ...ctx, link: `${siteUrl()}/download/${token}`, days: TOKEN_DAYS, maxDl: MAX_DL });
    } else if (row.kind === "rejected") {
      mail = rejectedMail({ ...ctx, reason: o.reject_reason || "" });
    } else {
      mail = receivedMail(ctx);
    }

    const providerId = await sendEmail(row.to_email, mail.subject, mail.html);
    await db().rpc("mark_email_result", { p_id: row.id, p_ok: true, p_provider: providerId, p_error: null });
    return true;
  } catch (e) {
    await logError("email.process", e, { emailId: row.id });
    await db().rpc("mark_email_result", { p_id: row.id, p_ok: false, p_provider: null, p_error: e instanceof Error ? e.message : String(e) });
    return false;
  }
}

async function sendNow(emailId: string | null) {
  if (!emailId) return;
  const { data } = await db().rpc("claim_email", { p_id: emailId });
  const row = (data as EmailRow[] | null)?.[0];
  if (row) await processEmail(row); // failures stay 'failed' and are retried by the cron worker
}

/** The ONLY entry point for delivering an ebook. Idempotent (see queue_delivery in SQL). */
export async function fulfilOrder(orderId: string, kind: "delivery" | "resend" = "delivery") {
  const { data: id, error } = await db().rpc("queue_delivery", { p_order: orderId, p_kind: kind });
  if (error) { await logError("fulfil.queue", error, { orderId }); return; }
  await sendNow(id as string | null);
}

export async function sendOrderMail(orderId: string, kind: "order_received" | "rejected") {
  const { data: id } = await db().rpc("queue_email", { p_order: orderId, p_kind: kind });
  await sendNow(id as string | null);
}

/** Cron worker: retry due emails (10m → 1h → 6h → 24h, max 5 attempts). */
export async function retryDueEmails(limit = 10) {
  const { data, error } = await db().rpc("claim_due_emails", { p_limit: limit });
  if (error) throw error;
  const rows = (data as EmailRow[]) ?? [];
  let ok = 0;
  for (const r of rows) if (await processEmail(r)) ok++;
  return { claimed: rows.length, sent: ok };
}
