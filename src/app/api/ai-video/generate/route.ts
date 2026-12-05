import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { videoGenerations } from "@/lib/db/schema";
import {
  campaignAssociation,
  context,
  HttpError,
  ownedProduct,
  route,
} from "@/lib/ai-video/access";
import { generateSchema } from "@/lib/ai-video/contracts";
import { avatars, readiness } from "@/lib/ai-video/config";
import { claimWarning, safeAssetUrl } from "@/lib/ai-video/security";
import { dispatch } from "@/lib/ai-video/pipeline";
import { rateLimit } from "@/lib/ai-video/limits";
export async function POST(req: Request) {
  return route(async () => {
    const ctx = await context(req);
    const input = generateSchema.parse(await req.json());
    const requestHash = createHash("sha256")
      .update(JSON.stringify({ ...input, workspaceId: ctx.workspaceId }))
      .digest("hex");
    const [existing] = await db
      .select()
      .from(videoGenerations)
      .where(eq(videoGenerations.requestId, input.requestId));
    if (existing) {
      if (
        existing.userId !== ctx.userId ||
        existing.workspaceId !== ctx.workspaceId ||
        existing.requestHash !== requestHash
      )
        throw new HttpError(
          409,
          "This request ID was already used for different content",
        );
      return NextResponse.json(
        { id: existing.id, status: existing.status },
        { status: 202 },
      );
    }
    if (!readiness().ready)
      throw new HttpError(
        503,
        "Video generation needs configuration. See the Studio setup checklist.",
      );
    const product = await ownedProduct(ctx.workspaceId, input.productId);
    try {
      safeAssetUrl(product.imageUrl);
      if (product.logoUrl) safeAssetUrl(product.logoUrl);
    } catch {
      throw new HttpError(
        400,
        "Add public HTTPS product and brand images before generating.",
      );
    }
    const avatar = avatars().find((a) => a.id === input.avatarId);
    if (!avatar) throw new HttpError(400, "Select an approved creator");
    const warning = claimWarning(input.script);
    if (warning) throw new HttpError(400, warning);
    const association = await campaignAssociation(
      ctx.workspaceId,
      input.campaignId,
    );
    await rateLimit(ctx.userId, "generate-day", 10, 86_400_000);
    const seconds = Math.ceil(input.script.split(/\s+/).length / 2.3);
    const perMinute = Number(process.env.AI_VIDEO_ESTIMATED_USD_PER_MINUTE);
    const estimatedCostUsd =
      Number.isFinite(perMinute) && perMinute > 0
        ? ((seconds / 60) * perMinute).toFixed(4)
        : null;
    const [job] = await db
      .insert(videoGenerations)
      .values({
        ...ctx,
        ...association,
        productId: product.id,
        product,
        avatarId: avatar.id,
        avatar,
        script: input.script,
        videoType: input.videoType,
        requestId: input.requestId,
        requestHash,
        approvedAt: new Date(),
        rightsConfirmedAt: new Date(),
        estimatedCostUsd,
      })
      .onConflictDoNothing()
      .returning();
    if (!job) {
      const [duplicate] = await db
        .select()
        .from(videoGenerations)
        .where(
          and(
            eq(videoGenerations.requestId, input.requestId),
            eq(videoGenerations.userId, ctx.userId),
            eq(videoGenerations.requestHash, requestHash),
          ),
        );
      if (duplicate)
        return NextResponse.json(
          { id: duplicate.id, status: duplicate.status },
          { status: 202 },
        );
      throw new HttpError(
        409,
        "You already have a video in progress. Wait for it to finish before creating another.",
      );
    }
    // Persist first: cron acts as the durable outbox when QStash is temporarily unavailable.
    await dispatch(job.id).catch(() => {});
    return NextResponse.json(
      { id: job.id, status: job.status },
      { status: 202 },
    );
  });
}
