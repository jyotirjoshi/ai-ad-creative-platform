import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { workspaces } from "@/lib/db/schema";
import { enqueueJob } from "@/lib/queue";

/**
 * Vercel Cron — runs every hour.
 * Queues a pull-results job for every workspace that has active Meta ads.
 * Configured in vercel.json crons array.
 */
export const maxDuration = 30;

export async function GET(req: NextRequest) {
  // Verify this is a Vercel cron call
  const authHeader = req.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const allWorkspaces = await db.select({ id: workspaces.id }).from(workspaces);

  for (const ws of allWorkspaces) {
    await enqueueJob("pullResults", { workspaceId: ws.id });
  }

  return NextResponse.json({ ok: true, queued: allWorkspaces.length });
}
