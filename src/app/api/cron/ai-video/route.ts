import { NextResponse } from "next/server";
import { recoverDueJobs } from "@/lib/ai-video/pipeline";
import { db } from "@/lib/db";
import { aiVideoUsage } from "@/lib/db/schema";
import { lt } from "drizzle-orm";
export async function GET(req: Request) {
  if (
    !process.env.CRON_SECRET ||
    req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`
  )
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await db.delete(aiVideoUsage).where(lt(aiVideoUsage.expiresAt, new Date()));
  return NextResponse.json(await recoverDueJobs());
}
