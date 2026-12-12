import Link from "next/link";
import { db } from "@/lib/db";
import { taka } from "@/lib/pricing";
import { STATUS_BN, type OrderStatus } from "@/lib/order-state";

const STATUSES: OrderStatus[] = ["pending", "processing", "paid", "completed", "rejected", "refunded"];

export default async function Orders({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; from?: string; to?: string }> }) {
  const { q = "", status = "", from = "", to = "" } = await searchParams;
  let query = db().from("orders")
    .select("id, order_no, amount, status, payment_mode, created_at, customers!inner(full_name, email, mobile), payments(method, customer_trx_id, state)")
    .order("created_at", { ascending: false }).limit(200);

  const term = q.trim().replace(/[%,()]/g, "");
  if (term) {
    if (term.includes("@")) query = query.ilike("customers.email", `%${term}%`);
    else if (/^\d{6,}$/.test(term)) query = query.ilike("customers.mobile", `%${term}%`);
    else query = query.ilike("order_no", `%${term}%`);
  }
  if (STATUSES.includes(status as OrderStatus)) query = query.eq("status", status);
  if (from) query = query.gte("created_at", new Date(from + "T00:00:00+06:00").toISOString());
  if (to) query = query.lte("created_at", new Date(to + "T23:59:59+06:00").toISOString());
  const { data: rows } = await query;

  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold">অর্ডার</h1>
      <form className="card mb-5 grid gap-3 !p-4 md:grid-cols-5">
        <input name="q" defaultValue={q} placeholder="Order ID / ইমেইল / মোবাইল" className="input md:col-span-2" />
        <select name="status" defaultValue={status} className="input"><option value="">সব স্ট্যাটাস</option>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_BN[s]}</option>)}</select>
        <input name="from" type="date" defaultValue={from} className="input" aria-label="শুরুর তারিখ" />
        <input name="to" type="date" defaultValue={to} className="input" aria-label="শেষ তারিখ" />
        <button className="btn !py-2 md:col-span-5 md:w-40">ফিল্টার</button>
      </form>
      <div className="card overflow-x-auto !p-0">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-soft"><tr>{["অর্ডার", "কাস্টমার", "মেথড / TrxID", "পরিমাণ", "স্ট্যাটাস", "তারিখ"].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
          <tbody>
            {(rows ?? []).map((o) => {
              const c = o.customers as unknown as { full_name: string; email: string; mobile: string };
              const p = (o.payments as unknown as { method: string; customer_trx_id: string | null }[])?.[0];
              return (
                <tr key={o.id} className="border-t border-line">
                  <td className="px-3 py-2"><Link className="text-brand underline" href={`/admin/orders/${o.id}`}>{o.order_no}</Link></td>
                  <td className="px-3 py-2">{c.full_name}<br /><span className="text-muted">{c.mobile}</span></td>
                  <td className="px-3 py-2">{p?.method}{p?.customer_trx_id ? ` · ${p.customer_trx_id}` : ""}</td>
                  <td className="px-3 py-2">{taka(Number(o.amount))}</td>
                  <td className="px-3 py-2">{STATUS_BN[o.status as OrderStatus]}</td>
                  <td className="px-3 py-2">{new Date(o.created_at).toLocaleString("bn-BD", { timeZone: "Asia/Dhaka" })}</td>
                </tr>);
            })}
            {!rows?.length && <tr><td colSpan={6} className="px-3 py-6 text-center text-muted">কোনো অর্ডার নেই</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
