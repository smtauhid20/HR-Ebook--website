import landing from "@/content/landing.json";
import site from "@/content/site.json";
import { db, dbConfigured } from "./db";

export type Landing = typeof landing;
export type Site = typeof site;

// Source order: Database (edited from admin panel) -> falls back to /content/*.json.
// So the site works before Supabase is connected, and admin edits win afterwards.

async function setting<T>(key: string): Promise<T | null> {
  if (!dbConfigured()) return null;
  try {
    const { data } = await db().from("site_settings").select("value").eq("key", key).maybeSingle();
    return (data?.value as T) ?? null;
  } catch { return null; }
}

function merge<T extends Record<string, unknown>>(base: T, over: Record<string, unknown> | null): T {
  if (!over) return base;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(over)) {
    const b = out[k];
    out[k] = v && typeof v === "object" && !Array.isArray(v) && b && typeof b === "object" && !Array.isArray(b)
      ? merge(b as Record<string, unknown>, v as Record<string, unknown>) : v;
  }
  return out as T;
}

export async function getLanding(): Promise<Landing> {
  const saved = await setting<Landing>("landing");
  return saved && saved.hero && saved.faq ? saved : landing;
}

export async function getSite(): Promise<Site> {
  let s = merge(site as unknown as Record<string, unknown>, await setting<Record<string, unknown>>("site")) as unknown as Site;
  if (dbConfigured()) {
    try {
      const { data: p } = await db().from("products").select("*").eq("slug", s.product.slug).maybeSingle();
      if (p) {
        const cover = p.cover_path ? db().storage.from("public-assets").getPublicUrl(p.cover_path).data.publicUrl : s.product.coverImage;
        s = { ...s, product: {
          ...s.product, title: p.title, subtitle: p.subtitle ?? s.product.subtitle, coverImage: cover,
          regularPrice: Number(p.regular_price), discountEnabled: p.discount_enabled,
          discountPercent: p.discount_percent != null ? Number(p.discount_percent) : null,
          offerPrice: p.offer_price != null ? Number(p.offer_price) : null,
          offerStart: p.offer_starts_at, offerEnd: p.offer_ends_at,
        } } as Site;
      }
    } catch { /* fall back to JSON */ }
  }
  return s;
}
