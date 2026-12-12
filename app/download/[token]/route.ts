import { NextResponse } from "next/server";
import { db, logError } from "@/lib/db";
import { sha256Hex } from "@/lib/security";
import { allow, clientIp } from "@/lib/request";

export const dynamic = "force-dynamic";

// Secure download: token (hash-matched, expiring, count-limited) -> 60-second signed URL
// from a PRIVATE bucket. The PDF never has a permanent public URL.
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{30,80}$/.test(token)) return new NextResponse("লিঙ্কটি সঠিক নয়।", { status: 404 });
  if (!(await allow(`dl:${clientIp(req)}`, 20, 600))) return new NextResponse("অনেকবার চেষ্টা হয়েছে, পরে চেষ্টা করুন।", { status: 429 });
  try {
    const { data: path } = await db().rpc("consume_download", { p_hash: await sha256Hex(token) });
    if (!path) return new NextResponse("লিঙ্কটির মেয়াদ শেষ বা সীমা অতিক্রম করেছে। অর্ডার নম্বরসহ আমাদের জানান, নতুন লিঙ্ক পাঠানো হবে।", { status: 410 });
    const { data, error } = await db().storage.from("ebooks").createSignedUrl(path as string, 60, { download: true });
    if (error || !data) throw error ?? new Error("sign failed");
    return NextResponse.redirect(data.signedUrl, 302);
  } catch (e) {
    await logError("download", e);
    return new NextResponse("ডাউনলোডে সমস্যা হয়েছে। অনুগ্রহ করে আমাদের জানান।", { status: 500 });
  }
}
