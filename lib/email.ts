import "server-only";
import { esc } from "./security";

const brand = "#172B4D", accent = "#14766B";

function layout(title: string, bodyHtml: string, site: string) {
  return `<!doctype html><html lang="bn"><body style="margin:0;background:#f2f6fa;font-family:'Segoe UI',Arial,sans-serif;color:#1a2332">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:14px;overflow:hidden;border:1px solid #e0e7f0">
<tr><td style="background:${brand};color:#fff;padding:22px 26px;font-size:20px;font-weight:700">📘 ${esc(site)}</td></tr>
<tr><td style="padding:26px;font-size:16px;line-height:1.7"><h2 style="margin:0 0 12px;color:${brand}">${esc(title)}</h2>${bodyHtml}</td></tr>
<tr><td style="padding:16px 26px;background:#f2f6fa;color:#5b697d;font-size:13px">এই ইমেইলটি স্বয়ংক্রিয়ভাবে পাঠানো হয়েছে। সহায়তার জন্য অর্ডার নম্বরসহ আমাদের জানান।</td></tr>
</table></td></tr></table></body></html>`;
}
const btn = (href: string, text: string) =>
  `<p style="margin:22px 0"><a href="${esc(href)}" style="background:${accent};color:#fff;padding:13px 26px;border-radius:10px;text-decoration:none;font-weight:700;display:inline-block">${esc(text)}</a></p>`;

export type MailCtx = { site: string; name: string; orderNo: string; product: string; amount: string; support: string };

export function deliveryMail(c: MailCtx & { link: string; days: number; maxDl: number }) {
  return {
    subject: `আপনার ইবুক প্রস্তুত — অর্ডার ${c.orderNo}`,
    html: layout("আপনার ইবুক প্রস্তুত 🎉", `
      <p>প্রিয় ${esc(c.name)}, ধন্যবাদ! আপনার পেমেন্ট নিশ্চিত হয়েছে।</p>
      <p><b>অর্ডার নম্বর:</b> ${esc(c.orderNo)}<br><b>ইবুক:</b> ${esc(c.product)}<br><b>পরিমাণ:</b> ${esc(c.amount)}</p>
      ${btn(c.link, "ইবুক ডাউনলোড করুন")}
      <p style="font-size:14px;color:#5b697d">নিরাপত্তার জন্য এই লিঙ্কটি ${c.days} দিন পর্যন্ত বৈধ এবং সর্বোচ্চ ${c.maxDl} বার ব্যবহার করা যাবে। লিঙ্কটি কারও সাথে শেয়ার করবেন না।</p>
      <p style="font-size:14px;color:#5b697d">লিঙ্ক কাজ না করলে এই ইমেইলের উত্তর দিন বা ${esc(c.support)} এ যোগাযোগ করুন।</p>`, c.site),
  };
}

export function receivedMail(c: MailCtx) {
  return {
    subject: `অর্ডার গৃহীত — ${c.orderNo}`,
    html: layout("আপনার অর্ডার গ্রহণ করা হয়েছে", `
      <p>প্রিয় ${esc(c.name)}, আপনার অর্ডার পেয়েছি এবং পেমেন্ট যাচাই চলছে।</p>
      <p><b>অর্ডার নম্বর:</b> ${esc(c.orderNo)}<br><b>পরিমাণ:</b> ${esc(c.amount)}</p>
      <p>যাচাই শেষ হলেই ইবুক এই ইমেইলে পাঠানো হবে।</p>`, c.site),
  };
}

export function rejectedMail(c: MailCtx & { reason: string }) {
  return {
    subject: `অর্ডার ${c.orderNo} — পেমেন্ট যাচাই করা যায়নি`,
    html: layout("পেমেন্ট যাচাই করা যায়নি", `
      <p>প্রিয় ${esc(c.name)}, দুঃখিত — আপনার অর্ডারের পেমেন্ট যাচাই করা সম্ভব হয়নি।</p>
      <p><b>কারণ:</b> ${esc(c.reason || "Transaction ID মেলেনি")}</p>
      <p>আপনি সঠিক Transaction ID/স্ক্রিনশটসহ আমাদের জানাতে পারেন (${esc(c.support)}), অথবা আবার অর্ডার করতে পারেন। টাকা কেটে থাকলে অর্ডার নম্বরসহ যোগাযোগ করুন।</p>
      <p><b>অর্ডার নম্বর:</b> ${esc(c.orderNo)}</p>`, c.site),
  };
}

/** Resend HTTP API. Returns provider message id. Throws on failure (caller retries). */
export async function sendEmail(to: string, subject: string, html: string): Promise<string> {
  const key = process.env.RESEND_API_KEY, from = process.env.EMAIL_FROM;
  if (!key || !from) throw new Error("RESEND_API_KEY / EMAIL_FROM not configured");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, html }),
  });
  const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
  if (!res.ok || !data.id) throw new Error(`Resend ${res.status}: ${data.message || "unknown error"}`);
  return data.id;
}
