import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { videoGenerations } from "@/lib/db/schema";
import {
  campaignAssociation,
  context,
  HttpError,
  ownedVideo,
  route,
} from "@/lib/ai-video/access";
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return route(async () => {
    const ctx = await context(req);
    const job = await ownedVideo((await params).id, ctx);
    if (job.status !== "completed")
      throw new HttpError(409, "Wait for the video to finish");
    const input = z
      .object({ campaignId: z.string().uuid().nullable() })
      .parse(await req.json());
    const association = await campaignAssociation(
      ctx.workspaceId,
      input.campaignId,
    );
    // Post-generation association changes records only; it never changes the rendered disclosure or CTA.
    if (association.affiliateUrl && !job.affiliateUrl)
      throw new HttpError(
        400,
        "Create a new video with this affiliate campaign selected so its affiliate disclosure is rendered.",
      );
    await db
      .update(videoGenerations)
      .set({ campaignId: association.campaignId, updatedAt: new Date() })
      .where(
        and(
          eq(videoGenerations.id, job.id),
          eq(videoGenerations.userId, ctx.userId),
        ),
      );
    return NextResponse.json({ ok: true });
  });
}
