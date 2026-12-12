"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { assertSameOrigin, login, logout, requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { fulfilOrder, sendOrderMail } from "@/lib/fulfil";

const audit = (admin: string, action: string, entity: string, id: string, meta?: object) =>
  db().from("audit_logs").insert({ admin_id: admin, action, entity, entity_id: id, meta });

// ---------- auth ----------
export async function loginAction(_: unknown, fd: FormData): Promise<{ error: string } | null> {
  await assertSameOrigin();
  const ip = ((await headers()).get("x-forwarded-for") || "0.0.0.0").split(",")[0].trim();
  const r = await login(String(fd.get("email") || ""), String(fd.get("password") || ""), ip);
  if (!r.ok) return { error: r.error };
  redirect("/admin/dashboard");
  return null;
}
export async function logoutAction() { await assertSameOrigin(); await logout(); redirect("/admin/login"); }

// ---------- orders ----------
export async function approveOrder(fd: FormData) {
  await assertSameOrigin();
  const s = await requireRole("manager");
  const id = String(fd.get("id"));
  const { data } = await db().rpc("approve_manual_payment", { p_order: id, p_admin: s.sub });
  if (data === "OK" || data === "ALREADY") await fulfilOrder(id); // idempotent
  revalidatePath(`/admin/orders/${id}`); revalidatePath("/admin/orders");
  redirect(`/admin/orders/${id}?r=${data}`);
}
export async function rejectOrder(fd: FormData) {
  await assertSameOrigin();
  const s = await requireRole("manager");
  const id = String(fd.get("id")), reason = String(fd.get("reason") || "").slice(0, 300);
  const { data } = await db().rpc("reject_order", { p_order: id, p_admin: s.sub, p_reason: reason });
  if (data === "OK") await sendOrderMail(id, "rejected");
  revalidatePath(`/admin/orders/${id}`);
  redirect(`/admin/orders/${id}?r=${data}`);
}
export async function resendEbook(fd: FormData) {
  await assertSameOrigin();
  const s = await requireRole("support");
  const id = String(fd.get("id"));
  await fulfilOrder(id, "resend");
  await audit(s.sub, "order.resend", "order", id);
  redirect(`/admin/orders/${id}?r=RESENT`);
}
export async function refundOrder(fd: FormData) {
  await assertSameOrigin();
  const s = await requireRole("owner");
  const id = String(fd.get("id"));
  const { data } = await db().rpc("refund_order", { p_order: id, p_admin: s.sub });
  redirect(`/admin/orders/${id}?r=${data}`);
}

// ---------- product & pricing ----------
const num = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : Number(v));
export async function savePricing(fd: FormData) {
  await assertSameOrigin();
  const s = await requireRole("manager");
  const regular = Number(fd.get("regular_price"));
  const percent = num(fd.get("discount_percent")), offer = num(fd.get("offer_price"));
  if (!(regular >= 0) || (percent !== null && (percent < 0 || percent > 100)) || (offer !== null && (offer < 0 || offer > regular))) redirect("/admin/products?e=invalid");
  const start = String(fd.get("offer_starts_at") || ""), end = String(fd.get("offer_ends_at") || "");
  const { error } = await db().from("products").update({
    title: String(fd.get("title") || "").trim(), subtitle: String(fd.get("subtitle") || "").trim(),
    regular_price: regular, discount_enabled: fd.get("discount_enabled") === "on",
    discount_percent: percent, offer_price: offer,
    offer_starts_at: start ? new Date(start + "+06:00").toISOString() : null,
    offer_ends_at: end ? new Date(end + "+06:00").toISOString() : null,
    is_published: fd.get("is_published") === "on",
  }).eq("slug", String(fd.get("slug")));
  if (error) redirect("/admin/products?e=" + encodeURIComponent(error.message));
  await audit(s.sub, "price.update", "product", String(fd.get("slug")), { regular, percent, offer });
  revalidatePath("/"); revalidatePath("/admin/products");
  redirect("/admin/products?ok=1");
}

export async function uploadFile(fd: FormData) {
  await assertSameOrigin();
  const s = await requireRole("manager");
  const kind = String(fd.get("kind")), slug = String(fd.get("slug"));
  const file = fd.get("file") as File | null;
  if (!file || file.size === 0) redirect("/admin/products?e=nofile");
  const { data: p } = await db().from("products").select("id").eq("slug", slug).single();
  if (!p) redirect("/admin/products?e=noproduct");

  if (kind === "pdf") {
    if (file.type !== "application/pdf" || file.size > 50 * 1024 * 1024) redirect("/admin/products?e=pdf");
    const { data: last } = await db().from("product_files").select("version").eq("product_id", p.id).order("version", { ascending: false }).limit(1);
    const version = (last?.[0]?.version ?? 0) + 1;
    const path = `${slug}/v${version}-${Date.now()}.pdf`;
    const { error } = await db().storage.from("ebooks").upload(path, Buffer.from(await file.arrayBuffer()), { contentType: "application/pdf", upsert: false });
    if (error) redirect("/admin/products?e=" + encodeURIComponent(error.message));
    await db().from("product_files").update({ is_current: false }).eq("product_id", p.id);
    await db().from("product_files").insert({ product_id: p.id, storage_path: path, file_name: file.name.slice(0, 120), size_bytes: file.size, version, is_current: true });
    await audit(s.sub, "file.replace", "product", slug, { version });
  } else if (kind === "cover" || kind === "logo" || kind === "favicon" || kind === "author") {
    if (!/^image\/(png|jpeg|webp|svg\+xml|x-icon|vnd\.microsoft\.icon)$/.test(file.type) || file.size > 5 * 1024 * 1024) redirect("/admin/products?e=image");
    const ext = file.type.split("/")[1].replace("svg+xml", "svg").replace("jpeg", "jpg").replace("x-icon", "ico").replace("vnd.microsoft.icon", "ico");
    const path = `${kind}-${Date.now()}.${ext}`;
    const { error } = await db().storage.from("public-assets").upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type });
    if (error) redirect("/admin/products?e=" + encodeURIComponent(error.message));
    const url = db().storage.from("public-assets").getPublicUrl(path).data.publicUrl;
    if (kind === "cover") await db().from("products").update({ cover_path: path }).eq("id", p.id);
    else await mergeSetting(kind === "author" ? "landing" : "site", kind === "author" ? { author: { photo: url } } : { [kind === "logo" ? "logoUrl" : "faviconUrl"]: url });
    await audit(s.sub, `image.${kind}`, "product", slug);
  }
  revalidatePath("/"); revalidatePath("/admin/products");
  redirect("/admin/products?ok=1");
}

// ---------- content & settings ----------
function deepMerge(a: Record<string, unknown>, b: Record<string, unknown>): Record<string, unknown> {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const cur = out[k];
    out[k] = v && typeof v === "object" && !Array.isArray(v) && cur && typeof cur === "object" && !Array.isArray(cur)
      ? deepMerge(cur as Record<string, unknown>, v as Record<string, unknown>) : v;
  }
  return out;
}
async function mergeSetting(key: string, patch: Record<string, unknown>) {
  const { getLanding } = await import("@/lib/content");
  const { data } = await db().from("site_settings").select("value").eq("key", key).maybeSingle();
  const cur = (data?.value as Record<string, unknown>) ?? (key === "landing" ? ((await getLanding()) as unknown as Record<string, unknown>) : {});
  await db().from("site_settings").upsert({ key, value: deepMerge(cur, patch), updated_at: new Date().toISOString() });
}

export async function saveLanding(fd: FormData) {
  await assertSameOrigin();
  const s = await requireRole("manager");
  let parsed: Record<string, unknown>;
  try { parsed = JSON.parse(String(fd.get("json"))); } catch { redirect("/admin/content?e=json"); }
  const need = ["hero", "problem", "solution", "benefits", "inside", "audience", "why", "author", "testimonials", "offer", "faq", "cta"];
  if (need.some((k) => !(k in parsed))) redirect("/admin/content?e=missing");
  await db().from("site_settings").upsert({ key: "landing", value: parsed, updated_at: new Date().toISOString() });
  await audit(s.sub, "content.update", "landing", "landing");
  revalidatePath("/"); redirect("/admin/content?ok=1");
}
export async function resetLanding() {
  await assertSameOrigin(); const s = await requireRole("manager");
  await db().from("site_settings").delete().eq("key", "landing");
  await audit(s.sub, "content.reset", "landing", "landing");
  revalidatePath("/"); redirect("/admin/content?ok=1");
}

export async function saveSettings(fd: FormData) {
  await assertSameOrigin();
  const s = await requireRole("manager");
  const g = (k: string) => String(fd.get(k) || "").trim();
  const wa = g("whatsappNumber").replace(/\D/g, "");
  await mergeSetting("site", {
    siteName: g("siteName"), description: g("description"), contactEmail: g("contactEmail"),
    whatsappNumber: wa, whatsappWelcome: g("whatsappWelcome"),
    autoPaymentEnabled: fd.get("autoPaymentEnabled") === "on",
    manualPayment: { bkash: g("bkash"), nagad: g("nagad"), rocket: g("rocket") },
    social: { facebook: g("facebook"), youtube: g("youtube"), linkedin: g("linkedin") },
  });
  await audit(s.sub, "settings.update", "settings", "site");
  revalidatePath("/"); redirect("/admin/settings?ok=1");
}
