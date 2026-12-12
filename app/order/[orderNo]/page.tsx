import Link from "next/link";
import { db, dbConfigured } from "@/lib/db";
import { STATUS_BN, type OrderStatus } from "@/lib/order-state";
import { taka } from "@/lib/pricing";

export const dynamic = "force-dynamic";
export const metadata = { title: "অর্ডারের অবস্থা", robots: { index: false } };

const NOTE: Record<string, string> = {
  ok: "পেমেন্ট নিশ্চিত হলে আপনার ইমেইলে ইবুক পাঠানো হবে।",
  failed: "পেমেন্ট সম্পন্ন হয়নি। চাইলে আবার অর্ডার করতে পারেন।",
  cancel: "আপনি পেমেন্ট বাতিল করেছেন।",
  review: "পেমেন্ট যাচাইয়ে সমস্যা হয়েছে — অনুগ্রহ করে অর্ডার নম্বরসহ আমাদের জানান, আমরা দ্রুত দেখব।",
};

export default async function OrderPage({ params, searchParams }: { params: Promise<{ orderNo: string }>; searchParams: Promise<{ s?: string }> }) {
  const { orderNo } = await params;
  const { s } = await searchParams;
  let order: { order_no: string; status: OrderStatus; amount: number; payment_mode: string } | null = null;
  if (dbConfigured() && /^EB-\d{4}-\d+$/.test(orderNo)) {
    const { data } = await db().from("orders").select("order_no,status,amount,payment_mode").eq("order_no", orderNo).maybeSingle();
    order = data as typeof order;
  }
  // Only non-personal info is shown (no name/email/mobile) — the order number alone is the lookup key.
  return (
    <main className="wrap max-w-xl py-16">
      <div className="card text-center">
        {order ? (<>
          <div className="text-5xl">{order.status === "rejected" ? "⚠️" : "✅"}</div>
          <h1 className="mt-2 text-2xl font-bold">অর্ডার নম্বর: {order.order_no}</h1>
          <p className="mt-2">অবস্থা: <b>{STATUS_BN[order.status]}</b> · {taka(Number(order.amount))}</p>
          <p className="mt-3 text-muted">
            {order.payment_mode === "manual" && order.status === "pending" ? "আপনার Transaction ID যাচাই চলছে। যাচাই শেষে ইমেইলে ইবুক পাঠানো হবে।" : NOTE[s ?? "ok"] ?? NOTE.ok}
          </p>
          <p className="mt-3 text-sm text-muted">ইমেইল না পেলে স্প্যাম ফোল্ডার দেখুন অথবা অর্ডার নম্বরসহ WhatsApp-এ জানান।</p>
        </>) : (<><h1 className="text-2xl font-bold">অর্ডার পাওয়া যায়নি</h1></>)}
        <Link href="/" className="btn mt-6">হোমে ফিরুন</Link>
      </div>
    </main>
  );
}
