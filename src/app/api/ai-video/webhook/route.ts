import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { videoGenerations } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { verifyCallback } from "@/lib/ai-video/security";
import { dispatch } from "@/lib/ai-video/pipeline";
export async function POST(req: Request) {
  const query = new URL(req.url).searchParams;
  const id = query.get("id") || "",
    provider = query.get("provider") || "";
  if (
    !z.string().uuid().safeParse(id).success ||
    !["heygen", "creatomate"].includes(provider) ||
    !verifyCallback(
      id,
      provider,
      query.get("expires") || "",
      query.get("signature") || "",
      process.env.AI_VIDEO_WEBHOOK_SECRET || "",
    )
  ) {
    return NextResponse.json(
      { error: "Invalid webhook signature" },
      { status: 401 },
    );
  }
  // Providers do not share a documented native signing protocol. Verify our per-job signed callback URL,
  // ignore the payload entirely, and confirm status/URLs using the authenticated provider GET in the worker.
  const [job] = await db
    .select({ status: videoGenerations.status })
    .from(videoGenerations)
    .where(eq(videoGenerations.id, id));
  if (job && ["presenter", "rendering", "storing"].includes(job.status)) {
    try {
      await dispatch(id);
    } catch {
      return NextResponse.json(
        { error: "Please retry delivery" },
        { status: 503 },
      );
    }
  }
  return NextResponse.json({ received: true });
}
