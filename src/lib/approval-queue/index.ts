/**
 * Approval Queue (Feature 10) — swipe-style queue for generated assets.
 * Approve, reject, or "make more like this".
 * Rejections are saved as learnings so the agent stops producing similar assets.
 */

import { db } from "@/lib/db";
import {
  generatedAssets,
  approvalQueueItems,
  learnings,
} from "@/lib/db/schema";
import { eq, and, isNull, desc } from "drizzle-orm";
import { callClaude } from "@/lib/ai/claude";
import { tracedCall } from "@/lib/tracing/langfuse";

/**
 * Get the next pending item in the approval queue for a workspace.
 */
export async function getNextApprovalItem(workspaceId: string) {
  const [item] = await db
    .select({
      queueItem: approvalQueueItems,
      asset: generatedAssets,
    })
    .from(approvalQueueItems)
    .innerJoin(generatedAssets, eq(approvalQueueItems.assetId, generatedAssets.id))
    .where(
      and(
        eq(approvalQueueItems.workspaceId, workspaceId),
        isNull(approvalQueueItems.decision),
      ),
    )
    .orderBy(desc(approvalQueueItems.createdAt))
    .limit(1);

  return item ?? null;
}

/**
 * Get all pending items (for the queue view).
 */
export async function getPendingQueue(workspaceId: string, limit = 50) {
  return db
    .select({
      queueItem: approvalQueueItems,
      asset: generatedAssets,
    })
    .from(approvalQueueItems)
    .innerJoin(generatedAssets, eq(approvalQueueItems.assetId, generatedAssets.id))
    .where(
      and(
        eq(approvalQueueItems.workspaceId, workspaceId),
        isNull(approvalQueueItems.decision),
      ),
    )
    .orderBy(desc(approvalQueueItems.createdAt))
    .limit(limit);
}

/**
 * Decide on an asset: approve, reject, or "make more like this".
 * Rejections generate a learning via Claude.
 */
export async function decideOnAsset(
  queueItemId: string,
  assetId: string,
  workspaceId: string,
  userId: string,
  decision: "approved" | "rejected" | "more_like_this",
  reason?: string,
): Promise<void> {
  // Update the queue item
  await db
    .update(approvalQueueItems)
    .set({
      decision,
      decisionById: userId,
      decisionAt: new Date(),
    })
    .where(eq(approvalQueueItems.id, queueItemId));

  // Update the asset status
  const assetStatus = decision === "approved" ? "approved" : decision === "rejected" ? "rejected" : "draft";
  await db
    .update(generatedAssets)
    .set({ status: assetStatus, rejectionReason: reason, updatedAt: new Date() })
    .where(eq(generatedAssets.id, assetId));

  // If rejected, save a learning
  if (decision === "rejected") {
    const [asset] = await db
      .select()
      .from(generatedAssets)
      .where(eq(generatedAssets.id, assetId))
      .limit(1);

    if (asset) {
      const learningText = await generateRejectionLearning(asset, reason);

      await db.insert(learnings).values({
        workspaceId,
        source: "rejection",
        text: learningText,
        category: asset.formatKey || asset.type,
        relatedAssetId: assetId,
        weight: 1,
      });
    }
  }

  // If "more like this", we don't generate immediately — the agent or user triggers it
  // The learning is that this style/angle works
  if (decision === "more_like_this") {
    const [asset] = await db
      .select()
      .from(generatedAssets)
      .where(eq(generatedAssets.id, assetId))
      .limit(1);

    if (asset) {
      const learningText = `"${asset.headline || asset.formatKey}" style was requested for more variants — this angle/format combination resonates with the user.`;

      await db.insert(learnings).values({
        workspaceId,
        source: "manual",
        text: learningText,
        category: asset.formatKey || asset.type,
        relatedAssetId: assetId,
        weight: 2, // Higher weight for positive signal
      });
    }
  }
}

/**
 * Generate a concise learning from a rejection using Claude.
 */
async function generateRejectionLearning(
  asset: typeof generatedAssets.$inferSelect,
  reason?: string,
): Promise<string> {
  return tracedCall(
    "rejection-learning",
    async () => {
      const prompt = `An ad was rejected by the user. Convert this rejection into a concise, actionable learning.

Asset type: ${asset.type}
Format: ${asset.formatKey || "unknown"}
Headline: ${asset.headline || "N/A"}
Body copy: ${asset.bodyCopy || "N/A"}
Rejection reason: ${reason || "No reason given"}

Write a single sentence learning, like:
- "morning-routine hooks beat ingredient hooks 2 to 1"
- "billboard format with 5+ word headlines gets rejected"

Learning (one sentence):`;

      const result = await callClaude(prompt, {
        traceName: "rejection-learning",
        model: "haiku",
        temperature: 0.3,
        maxTokens: 100,
      });

      return result.trim();
    },
    { input: { assetId: asset.id, reason } },
  );
}
