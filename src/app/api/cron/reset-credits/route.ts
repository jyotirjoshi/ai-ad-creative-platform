import { NextRequest, NextResponse } from "next/server";
import { resetMonthlyCredits } from "@/lib/billing/credits";

/**
 * Vercel Cron — runs on the 1st of every month at 00:00 UTC.
 * Resets monthly credits for all users.
 */
export const maxDuration = 30;

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await resetMonthlyCredits();
  return NextResponse.json({ ok: true });
}
