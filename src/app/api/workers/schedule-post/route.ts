import { NextRequest, NextResponse } from "next/server";
import { verifyWorkerRequest, unauthorized } from "../_verify";
import { schedulePost } from "@/lib/content-calendar";

export const maxDuration = 30;

export async function POST(req: NextRequest) {
  const { valid, body } = await verifyWorkerRequest(req);
  if (!valid) return unauthorized();

  const { workspaceId, assetId, scheduledAt, platform, caption } = body as {
    workspaceId: string;
    assetId: string;
    scheduledAt: string;
    platform: "tiktok" | "instagram" | "youtube_shorts";
    caption?: string;
  };

  const eventId = await schedulePost({
    workspaceId,
    assetId,
    scheduledAt: new Date(scheduledAt),
    platform,
    caption,
  });

  return NextResponse.json({ ok: true, eventId });
}
