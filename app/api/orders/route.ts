import { NextResponse } from "next/server";
import { db, dbConfigured, logError } from "@/lib/db";
import { validateOrder } from "@/lib/validation";
import { allow, clientIp, sameOrigin } from "@/lib/request";
import { sendOrderMail } from "@/lib/fulfil";
import { initPayment } from "@/lib/payments/aamarpay";
import { getSite } from "@/lib/content";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ message: "অনুরোধ গ্রহণযোগ্য নয়।" }, { status: 403 });
  if (!dbConfigured()) return NextResponse.json({ message: "সিস্টেম এখনো কনফিগার করা হয়নি।" }, { status: 503 });

  const ip = clientIp(req);
  if (!(await allow(`order:${ip}`, 8, 600))) {
    return NextResponse.json({ message: "অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।" }, { status: 429 });
  }

  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ message: "অবৈধ অনুরোধ।" }, { status: 400 }); }
  const v = validateOrder(body);
  if (!v.ok) return NextResponse.json({ message: v.error }, { status: 400 });
  const o = v.value;

  try {
    const site = await getSite();
    const { data, error } = await db().rpc("create_order", {
      p_slug: site.product.slug, p_name: o.fullName, p_email: o.email, p_mobile: o.mobile,
      p_mode: o.mode, p_method: o.method, p_trx: o.trxId, p_ip: ip === "0.0.0.0" ? null : ip,
    });
    if (error) {
      if (error.code === "23505") return NextResponse.json({ message: "এই Transaction ID আগেই ব্যবহৃত হয়েছে। সঠিক ID দিন।" }, { status: 409 });
      if (error.message.includes("PRODUCT_NOT_FOUND")) return NextResponse.json({ message: "পণ্যটি এখন বিক্রির জন্য উপলব্ধ নয়।" }, { status: 404 });
      throw error;
    }
    const row = (data as { o_id: string; o_no: string; o_amount: number }[])[0];

    if (o.mode === "manual") {
      await sendOrderMail(row.o_id, "order_received");
      return NextResponse.json({ orderNo: row.o_no, redirect: `/order/${row.o_no}`, message: "অর্ডার গৃহীত হয়েছে। পেমেন্ট যাচাইয়ের পর ইমেইলে ইবুক পাঠানো হবে।" });
    }

    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || site.siteUrl).replace(/\/$/, "");
    const { paymentUrl } = await initPayment({
      orderNo: row.o_no, amount: Number(row.o_amount), name: o.fullName, email: o.email,
      phone: o.mobile, desc: site.product.title, siteUrl,
    });
    return NextResponse.json({ orderNo: row.o_no, redirect: paymentUrl, message: "পেমেন্ট পেজে নেওয়া হচ্ছে…" });
  } catch (e) {
    await logError("orders.create", e);
    return NextResponse.json({ message: "কিছু ভুল হয়েছে। আবার চেষ্টা করুন বা WhatsApp-এ জানান।" }, { status: 500 });
  }
}
