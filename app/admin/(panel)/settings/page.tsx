import { requireRole } from "@/lib/auth";
import { getSite } from "@/lib/content";
import { saveSettings } from "../../actions";

export default async function Settings({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  await requireRole("manager");
  const { ok } = await searchParams;
  const S = await getSite();
  const soc = (S as unknown as { social?: Record<string, string> }).social ?? {};
  const gw = process.env.PAYMENT_GATEWAY, email = !!process.env.RESEND_API_KEY;
  return (
    <form action={saveSettings} className="card max-w-3xl grid gap-3 md:grid-cols-2">
      <h1 className="text-2xl font-bold md:col-span-2">ওয়েবসাইট সেটিংস</h1>
      {ok && <p className="rounded bg-teal/10 p-3 text-sm md:col-span-2">সংরক্ষিত হয়েছে।</p>}
      <label>ওয়েবসাইটের নাম<input name="siteName" defaultValue={S.siteName} className="input" required /></label>
      <label>কন্টাক্ট ইমেইল<input name="contactEmail" type="email" defaultValue={S.contactEmail} className="input" /></label>
      <label className="md:col-span-2">SEO বিবরণ (Meta Description)<textarea name="description" defaultValue={S.description} className="input" rows={2} /></label>
      <label>WhatsApp নম্বর (দেশ কোডসহ, যেমন 8801XXXXXXXXX)<input name="whatsappNumber" defaultValue={S.whatsappNumber} className="input" /></label>
      <label>WhatsApp ওয়েলকাম মেসেজ<input name="whatsappWelcome" defaultValue={S.whatsappWelcome} className="input" /></label>
      <label>bKash নম্বর<input name="bkash" defaultValue={S.manualPayment.bkash} className="input" /></label>
      <label>Nagad নম্বর<input name="nagad" defaultValue={S.manualPayment.nagad} className="input" /></label>
      <label>Rocket নম্বর<input name="rocket" defaultValue={S.manualPayment.rocket} className="input" /></label>
      <label className="flex items-end gap-2 pb-3"><input type="checkbox" name="autoPaymentEnabled" defaultChecked={S.autoPaymentEnabled} /> কার্ড/অটোমেটিক পেমেন্ট চালু</label>
      <label>Facebook লিঙ্ক<input name="facebook" defaultValue={soc.facebook} className="input" /></label>
      <label>YouTube লিঙ্ক<input name="youtube" defaultValue={soc.youtube} className="input" /></label>
      <label>LinkedIn লিঙ্ক<input name="linkedin" defaultValue={soc.linkedin} className="input" /></label>
      <div className="rounded-xl bg-soft p-3 text-sm md:col-span-2">
        <b>সার্ভার কনফিগারেশন অবস্থা</b> (গোপন কী এখানে দেখানো/সংরক্ষণ হয় না — Vercel Environment Variables-এ থাকে):<br />
        পেমেন্ট গেটওয়ে: {gw ? `✅ ${gw}` : "❌ সেট করা নেই"} · ইমেইল (Resend): {email ? "✅ কনফিগার করা" : "❌ সেট করা নেই"}
      </div>
      <button className="btn !py-2 md:col-span-2 md:w-48">সংরক্ষণ করুন</button>
    </form>
  );
}
