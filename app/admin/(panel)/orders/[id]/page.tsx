import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { taka } from "@/lib/pricing";
import { STATUS_BN, type OrderStatus } from "@/lib/order-state";
import { approveOrder, rejectOrder, resendEbook, refundOrder } from "../../../actions";

const MSG: Record<string, string> = {
  OK: "সম্পন্ন হয়েছে।", ALREADY: "এই অর্ডার আগেই নিশ্চিত — ডাবল ডেলিভারি হয়নি।", INVALID_STATE: "এই অবস্থা থেকে এই কাজ করা যায় না।",
  NO_PENDING_PAYMENT: "যাচাইযোগ্য পেমেন্ট পাওয়া যায়নি।", NOT_MANUAL: "এটি ম্যানুয়াল পেমেন্ট নয়।", RESENT: "ইবুক পুনরায় পাঠানোর চেষ্টা হয়েছে (নিচে ইমেইল লগ দেখুন)।",
};

export default async function OrderDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ r?: string }> }) {
  const { id } = await params; const { r } = await searchParams;
  const s = await requireRole("support");
  const { data: o } = await db().from("orders")
    .select("*, customers(full_name,email,mobile), products(title), payments(*)").eq("id", id).maybeSingle();
  if (!o) notFound();
  const { data: mails } = await db().from("email_logs").select("*").eq("order_id", id).order("created_at", { ascending: false });
  const c = o.customers as { full_name: string; email: string; mobile: string };
  const pay = (o.payments as { method: string; customer_trx_id: string | null; sender_number: string | null; state: string; gateway: string | null; gateway_txn_id: string | null }[])[0];
  const st = o.status as OrderStatus;
  const canDecide = ["pending", "processing"].includes(st) && s.role !== "support";

  return (
    <div className="max-w-3xl">
      <Link href="/admin/orders" className="text-sm text-brand underline">← সব অর্ডার</Link>
      <h1 className="my-3 text-2xl font-bold">{o.order_no} <span className="text-base font-normal text-muted">· {STATUS_BN[st]}</span></h1>
      {r && <p className="mb-4 rounded bg-teal/10 p-3 text-sm">{MSG[r] ?? r}</p>}
      <div className="card grid gap-2 md:grid-cols-2">
        <div><b>কাস্টমার:</b> {c.full_name}</div><div><b>মোবাইল:</b> {c.mobile}</div>
        <div><b>ইমেইল:</b> {c.email}</div><div><b>পরিমাণ:</b> {taka(Number(o.amount))} <span className="text-muted">(রেগুলার {taka(Number(o.regular_price))})</span></div>
        <div><b>পেমেন্ট মোড:</b> {o.payment_mode}</div><div><b>মেথড:</b> {pay?.method}</div>
        <div><b>Transaction ID:</b> {pay?.customer_trx_id ?? pay?.gateway_txn_id ?? "—"}</div><div><b>পেমেন্ট অবস্থা:</b> {pay?.state}</div>
        <div><b>ডেলিভারি:</b> {o.delivered_at ? new Date(o.delivered_at).toLocaleString("bn-BD", { timeZone: "Asia/Dhaka" }) : "এখনো নয়"}</div>
        {o.reject_reason && <div><b>বাতিলের কারণ:</b> {o.reject_reason}</div>}
      </div>

      {canDecide && (
        <div className="card mt-5">
          <h2 className="mb-1 font-bold">ম্যানুয়াল পেমেন্ট যাচাই</h2>
          <p className="mb-3 text-sm text-muted">আপনার bKash/Nagad/Rocket অ্যাকাউন্টে Transaction ID <b>{pay?.customer_trx_id}</b> ও পরিমাণ <b>{taka(Number(o.amount))}</b> মিলিয়ে দেখুন, তারপর অনুমোদন করুন।</p>
          <form action={approveOrder} className="mb-4"><input type="hidden" name="id" value={o.id} />
            <button className="btn !py-2">✅ অনুমোদন করে ইবুক পাঠান</button></form>
          <form action={rejectOrder} className="flex flex-wrap gap-2"><input type="hidden" name="id" value={o.id} />
            <input name="reason" required placeholder="বাতিলের কারণ (কাস্টমারকে ইমেইলে জানানো হবে)" className="input flex-1" />
            <button className="rounded-xl bg-red-700 px-5 py-2 font-bold text-white">বাতিল করুন</button></form>
        </div>)}

      {["paid", "completed"].includes(st) && (
        <div className="card mt-5 flex flex-wrap gap-3">
          <form action={resendEbook}><input type="hidden" name="id" value={o.id} /><button className="btn !py-2">📧 ইবুক পুনরায় ইমেইল করুন</button></form>
          {s.role === "owner" && <form action={refundOrder}><input type="hidden" name="id" value={o.id} /><button className="rounded-xl border border-red-700 px-5 py-2 font-bold text-red-700">রিফান্ড চিহ্নিত করুন</button></form>}
        </div>)}

      <div className="card mt-5 overflow-x-auto"><h2 className="mb-2 font-bold">ইমেইল লগ</h2>
        <table className="w-full min-w-[480px] text-left text-sm"><tbody>
          {(mails ?? []).map((m) => <tr key={m.id} className="border-t border-line"><td className="py-1">{m.kind}</td><td>{m.state}</td><td>চেষ্টা {m.attempts}</td><td className="text-red-700">{m.last_error?.slice(0, 80)}</td></tr>)}
          {!mails?.length && <tr><td className="py-2 text-muted">কোনো ইমেইল নেই</td></tr>}
        </tbody></table></div>
    </div>
  );
}
