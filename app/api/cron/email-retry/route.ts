import { NextResponse } from "next/server";
import { retryDueEmails } from "@/lib/fulfil";
import { safeEqual } from "@/lib/security";
import { logError } from "@/lib/db";

export const dynamic = "force-dynamic";

// Vercel Cron calls this with "Authorization: Bearer $CRON_SECRET".
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET || "";
  const got = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
  if (secret.length < 16 || !safeEqual(got, secret)) return new NextResponse("forbidden", { status: 403 });
  try {
    return NextResponse.json(await retryDueEmails(20));
  } catch (e) {
    await logError("cron.email", e);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
