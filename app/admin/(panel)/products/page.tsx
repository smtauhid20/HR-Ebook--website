import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { getSite } from "@/lib/content";
import { computePrice, taka } from "@/lib/pricing";
import { savePricing, uploadFile } from "../../actions";

// ISO -> "YYYY-MM-DDTHH:mm" in Bangladesh time for <input type=datetime-local>
const bd = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + 6 * 36e5).toISOString().slice(0, 16) : "");

export default async function Products({ searchParams }: { searchParams: Promise<{ ok?: string; e?: string }> }) {
  await requireRole("manager");
  const { ok, e } = await searchParams;
  const site = await getSite();
  const { data: p } = await db().from("products").select("*").eq("slug", site.product.slug).maybeSingle();
  const { data: files } = await db().from("product_files").select("*").eq("product_id", p?.id ?? "").order("version", { ascending: false });
  if (!p) return <p>পণ্য পাওয়া যায়নি — schema.sql-এর seed অংশ চালিয়েছেন কি?</p>;
  const price = computePrice(site.product);
  const current = files?.find((f) => f.is_current);

  return (
    <div className="max-w-3xl">
      <h1 className="mb-4 text-2xl font-bold">পণ্য ও মূল্য</h1>
      {ok && <p className="mb-4 rounded bg-teal/10 p-3 text-sm">সংরক্ষিত হয়েছে।</p>}
      {e && <p className="mb-4 rounded bg-red-50 p-3 text-sm text-red-700">ত্রুটি: {e}</p>}

      <form action={savePricing} className="card grid gap-3 md:grid-cols-2">
        <input type="hidden" name="slug" value={p.slug} />
        <label className="md:col-span-2">শিরোনাম<input name="title" defaultValue={p.title} className="input" required /></label>
        <label className="md:col-span-2">সাবটাইটেল<input name="subtitle" defaultValue={p.subtitle ?? ""} className="input" /></label>
        <label>Regular Price (৳)<input name="regular_price" type="number" step="0.01" min="0" defaultValue={p.regular_price} className="input" required /></label>
        <label>Discount (%)<input name="discount_percent" type="number" step="0.01" min="0" max="100" defaultValue={p.discount_percent ?? ""} className="input" /></label>
        <label>Offer Price (৳) <span className="text-xs text-muted">— দিলে % এর বদলে এটি কাজ করবে</span><input name="offer_price" type="number" step="0.01" min="0" defaultValue={p.offer_price ?? ""} className="input" /></label>
        <label className="flex items-end gap-2 pb-3"><input type="checkbox" name="discount_enabled" defaultChecked={p.discount_enabled} /> ছাড় চালু</label>
        <label>অফার শুরু (বাংলাদেশ সময়)<input name="offer_starts_at" type="datetime-local" defaultValue={bd(p.offer_starts_at)} className="input" /></label>
        <label>অফার শেষ (বাংলাদেশ সময়)<input name="offer_ends_at" type="datetime-local" defaultValue={bd(p.offer_ends_at)} className="input" /></label>
        <label className="flex items-center gap-2 md:col-span-2"><input type="checkbox" name="is_published" defaultChecked={p.is_published} /> বিক্রির জন্য প্রকাশিত (বন্ধ থাকলে অর্ডার নেওয়া যাবে না)</label>
        <p className="text-sm md:col-span-2">বর্তমান গ্রাহক-মূল্য: <b>{taka(price.current)}</b>{price.offerActive && <> (রেগুলার {taka(price.regular)}, সাশ্রয় {taka(price.saving)})</>}</p>
        <button className="btn !py-2 md:col-span-2 md:w-48">সংরক্ষণ করুন</button>
      </form>

      <div className="card mt-6">
        <h2 className="mb-2 font-bold">ইবুক PDF (প্রাইভেট স্টোরেজ)</h2>
        <p className="mb-3 text-sm text-muted">{current ? `বর্তমান: ${current.file_name} (v${current.version}, ${(Number(current.size_bytes) / 1048576).toFixed(1)} MB)` : "এখনো PDF আপলোড হয়নি — ডেলিভারির আগে আপলোড আবশ্যক।"}</p>
        <form action={uploadFile} className="flex flex-wrap gap-2"><input type="hidden" name="slug" value={p.slug} /><input type="hidden" name="kind" value="pdf" />
          <input type="file" name="file" accept="application/pdf" required className="input flex-1" /><button className="btn !py-2">আপলোড / প্রতিস্থাপন</button></form>
        <p className="mt-2 text-xs text-muted">সর্বোচ্চ ৫০ MB। নতুন ফাইল আপলোড করলে নতুন অর্ডার/রিসেন্ডে নতুনটি যাবে।</p>
      </div>

      <div className="card mt-6">
        <h2 className="mb-2 font-bold">ছবি আপলোড</h2>
        {(["cover", "author", "logo", "favicon"] as const).map((k) => (
          <form key={k} action={uploadFile} className="mb-2 flex flex-wrap items-center gap-2"><input type="hidden" name="slug" value={p.slug} /><input type="hidden" name="kind" value={k} />
            <span className="w-28 text-sm">{{ cover: "বইয়ের কভার", author: "লেখকের ছবি", logo: "লোগো", favicon: "Favicon" }[k]}</span>
            <input type="file" name="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,image/x-icon" required className="input flex-1" /><button className="btn !py-1.5 !text-base">আপলোড</button></form>))}
      </div>
    </div>
  );
}
