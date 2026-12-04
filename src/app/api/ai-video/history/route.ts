import { NextResponse } from "next/server";
import { and, desc, eq, lt } from "drizzle-orm";
import { db } from "@/lib/db";
import { videoGenerations } from "@/lib/db/schema";
import { context, HttpError, route } from "@/lib/ai-video/access";
import { videoView } from "@/lib/ai-video/views";
export async function GET(req: Request) {
  return route(async () => {
    const ctx = await context(req);
    const cursor = new URL(req.url).searchParams.get("before");
    if (cursor && !Number.isFinite(Date.parse(cursor)))
      throw new HttpError(400, "Invalid history cursor");
    const rows = await db
      .select()
      .from(videoGenerations)
      .where(
        and(
          eq(videoGenerations.userId, ctx.userId),
          eq(videoGenerations.workspaceId, ctx.workspaceId),
          cursor ? lt(videoGenerations.createdAt, new Date(cursor)) : undefined,
        ),
      )
      .orderBy(desc(videoGenerations.createdAt))
      .limit(21);
    return NextResponse.json({
      videos: await Promise.all(rows.slice(0, 20).map(videoView)),
      nextCursor: rows.length > 20 ? rows[19].createdAt.toISOString() : null,
    });
  });
}
