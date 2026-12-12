import { requireRole } from "@/lib/auth";
import { getLanding } from "@/lib/content";
import { saveLanding, resetLanding } from "../../actions";

export default async function ContentPage({ searchParams }: { searchParams: Promise<{ ok?: string; e?: string }> }) {
  await requireRole("manager");
  const { ok, e } = await searchParams;
  const L = await getLanding();
  return (
    <div className="max-w-4xl">
      <h1 className="mb-2 text-2xl font-bold">ল্যান্ডিং পেজ কনটেন্ট</h1>
      <p className="mb-4 text-sm text-muted">নিচের লেখাগুলো (বাংলা টেক্সট) বদলান; কাঠামো (<code>{"{ } [ ] \" ,"}</code>) ঠিক রাখুন। সেভ করলে সাথে সাথে সাইটে আপডেট হবে। ভুল হলে “ডিফল্টে ফেরান” চাপুন।
        রিভিউ যোগ করতে <code>testimonials.items</code>-এ <code>{`{"name":"নাম","text":"মতামত"}`}</code> দিন — শুধু আসল ক্রেতার অনুমতিসহ।</p>
      {ok && <p className="mb-3 rounded bg-teal/10 p-3 text-sm">সংরক্ষিত হয়েছে।</p>}
      {e && <p className="mb-3 rounded bg-red-50 p-3 text-sm text-red-700">{e === "json" ? "JSON ফরম্যাট ভুল — কমা/কোটেশন দেখুন।" : "কিছু সেকশন বাদ পড়েছে।"}</p>}
      <form action={saveLanding}>
        <textarea name="json" defaultValue={JSON.stringify(L, null, 2)} spellCheck={false} className="input h-[60vh] font-mono text-sm" dir="ltr" />
        <button className="btn mt-3 !py-2">সংরক্ষণ করুন</button>
      </form>
      <form action={resetLanding} className="mt-3"><button className="text-sm text-red-700 underline">ডিফল্টে ফেরান</button></form>
    </div>
  );
}
