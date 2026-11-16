/**
 * Background Worker — processes all BullMQ jobs.
 * Run with: npm run worker
 * Dev: npm run worker:dev
 */

import { createWorker, getRedis, QUEUE_NAMES, type QueueName } from "@/lib/queue";
import { processBrandLearning } from "@/lib/brand-learning";
import { storeAdRadarItems, fetchAdLibraryAds } from "@/lib/meta/ad-library";
import { processAudienceResearch } from "@/lib/audience-research";
import { generateStaticAd } from "@/lib/static-ad";
import { remixAd } from "@/lib/remix";
import { generateCreator } from "@/lib/ai-creators";
import { generateUgcVideo } from "@/lib/ugc-video";
import { bulkMetaLaunch } from "@/lib/meta/marketing-api";
import { pullAdInsights } from "@/lib/results";
import { schedulePost } from "@/lib/content-calendar";
import { spawnWinnerVariations, createResultLearning } from "@/lib/learning-loop";
import { db } from "@/lib/db";
import { adResults, generatedAssets, learnings } from "@/lib/db/schema";
import { eq, and, desc } from "drizzle-orm";

console.log("[worker] Starting background worker...");

// ─── Brand Learning Worker ─────────────────────────────
createWorker("brandLearn", async (job) => {
  const { profileId, userId, workspaceId, url } = job.data as {
    profileId: string;
    userId: string;
    workspaceId: string;
    url: string;
  };
  console.log(`[brandLearn] Processing ${profileId} for ${url}`);
  await processBrandLearning(profileId, userId, workspaceId, url);
  return { profileId, status: "complete" };
});

// ─── Ad Radar Worker ───────────────────────────────────
createWorker("adRadar", async (job) => {
  const { workspaceId, searchTerm } = job.data as {
    workspaceId: string;
    searchTerm: string;
  };
  console.log(`[adRadar] Fetching ads for "${searchTerm}"`);
  const { ads } = await fetchAdLibraryAds({ searchTerm, limit: 50 });
  const stored = await storeAdRadarItems(workspaceId, ads);
  return { stored };
});

// ─── Audience Research Worker ──────────────────────────
createWorker("audienceResearch", async (job) => {
  const { researchId, userId, workspaceId, brandName, competitors } = job.data as {
    researchId: string;
    userId: string;
    workspaceId: string;
    brandName: string;
    competitors: string[];
  };
  console.log(`[audienceResearch] Processing ${researchId}`);
  await processAudienceResearch(researchId, userId, workspaceId, brandName, competitors);
  return { researchId, status: "complete" };
});

// ─── Generate Ad Worker ────────────────────────────────
createWorker("generateAd", async (job) => {
  const { conceptId, workspaceId, userId, brandProfileId, variantCount } = job.data as {
    conceptId: string;
    workspaceId: string;
    userId: string;
    brandProfileId: string;
    variantCount?: number;
  };
  console.log(`[generateAd] Generating ad for concept ${conceptId}`);
  const assetIds = await generateStaticAd(
    conceptId,
    workspaceId,
    userId,
    brandProfileId,
    variantCount ?? 3,
  );
  return { assetIds };
});

// ─── Remix Worker ──────────────────────────────────────
createWorker("remixAd", async (job) => {
  const { sourceImageUrl, workspaceId, userId, brandProfileId } = job.data as {
    sourceImageUrl: string;
    workspaceId: string;
    userId: string;
    brandProfileId: string;
  };
  console.log(`[remixAd] Remixing ${sourceImageUrl}`);
  const assetId = await remixAd(sourceImageUrl, workspaceId, userId, brandProfileId);
  return { assetId };
});

// ─── Generate Creator Worker ───────────────────────────
createWorker("generateCreator", async (job) => {
  const { workspaceId, userId, spec } = job.data as {
    workspaceId: string;
    userId: string;
    spec: Parameters<typeof generateCreator>[2];
  };
  console.log(`[generateCreator] Generating creator "${spec.name}"`);
  const creatorId = await generateCreator(workspaceId, userId, spec);
  return { creatorId };
});

// ─── UGC Video Worker ───────────────────────────────────
createWorker("ugcVideo", async (job) => {
  const {
    conceptId,
    creatorId,
    workspaceId,
    userId,
    brandName,
    product,
    hook,
    persona,
    toneWords,
    duration,
  } = job.data as {
    conceptId: string;
    creatorId: string;
    workspaceId: string;
    userId: string;
    brandName: string;
    product: string;
    hook: string;
    persona: string;
    toneWords: string[];
    duration: number;
  };
  console.log(`[ugcVideo] Generating UGC video for concept ${conceptId}`);
  const assetId = await generateUgcVideo(
    conceptId,
    creatorId,
    workspaceId,
    userId,
    brandName,
    product,
    hook,
    persona,
    toneWords,
    duration,
  );
  return { assetId };
});

// ─── Meta Launch Worker ────────────────────────────────
createWorker("metaLaunch", async (job) => {
  const { workspaceId, campaignId, userId, budgetDaily } = job.data as {
    workspaceId: string;
    campaignId: string;
    userId: string;
    budgetDaily: number;
  };
  console.log(`[metaLaunch] Launching campaign ${campaignId} with $${budgetDaily}/day`);
  const launchId = await bulkMetaLaunch({
    workspaceId,
    campaignId,
    userId,
    budgetDaily,
  });
  return { launchId };
});

// ─── Pull Results Worker (Scheduled) ───────────────────
createWorker("pullResults", async (job) => {
  const { workspaceId } = job.data as { workspaceId: string };
  console.log(`[pullResults] Pulling insights for workspace ${workspaceId}`);
  const pulled = await pullAdInsights(workspaceId);

  // After pulling, check for new winners and create learnings
  // Only process winners that don't already have a learning
  const recentWinners = await db
    .select({
      id: adResults.id,
      assetId: adResults.assetId,
    })
    .from(adResults)
    .innerJoin(generatedAssets, eq(adResults.assetId, generatedAssets.id))
    .where(
      and(
        eq(adResults.isWinner, true),
        eq(generatedAssets.workspaceId, workspaceId),
      ),
    )
    .orderBy(desc(adResults.pulledAt))
    .limit(10);

  for (const result of recentWinners) {
    // Check if a learning already exists for this asset to avoid duplicates
    const existingLearning = await db
      .select({ id: learnings.id })
      .from(learnings)
      .where(
        and(
          eq(learnings.relatedAssetId, result.assetId),
          eq(learnings.source, "result"),
        ),
      )
      .limit(1);

    if (existingLearning.length === 0) {
      await createResultLearning(workspaceId, result.assetId, true);
      await spawnWinnerVariations(workspaceId, result.assetId);
    }
  }

  return { pulled };
});

// ─── Schedule Post Worker ──────────────────────────────
createWorker("schedulePost", async (job) => {
  const { workspaceId, assetId, scheduledAt, platform, caption } = job.data as {
    workspaceId: string;
    assetId: string;
    scheduledAt: string;
    platform: "tiktok" | "instagram" | "youtube_shorts";
    caption?: string;
  };
  console.log(`[schedulePost] Scheduling ${assetId} for ${platform}`);
  const eventId = await schedulePost({
    workspaceId,
    assetId,
    scheduledAt: new Date(scheduledAt),
    platform,
    caption,
  });
  return { eventId };
});

// ─── Keep alive ─────────────────────────────────────────
console.log("[worker] All workers started. Press Ctrl+C to stop.");

process.on("SIGINT", () => {
  console.log("[worker] Shutting down...");
  getRedis().quit();
  process.exit(0);
});

process.on("SIGTERM", () => {
  console.log("[worker] Received SIGTERM, shutting down...");
  getRedis().quit();
  process.exit(0);
});
