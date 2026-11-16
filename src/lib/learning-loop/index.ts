/**
 * Learning Loop (Feature 14).
 * Every result and rejection becomes a short learning.
 * Learnings are stored as text plus embeddings (pgvector).
 * The Planner reads the most relevant ones.
 * Winners automatically spawn variations (same hook, different creator/format/opening).
 */

import { db } from "@/lib/db";
import { learnings, generatedAssets, adResults, campaigns, campaignConcepts } from "@/lib/db/schema";
import { eq, and, desc, sql } from "drizzle-orm";
import { callClaude } from "@/lib/ai/claude";
import { tracedCall } from "@/lib/tracing/langfuse";
import { getQueue } from "@/lib/queue";

/**
 * Create a learning from a performance result.
 * Called after insights are pulled and a winner or loser is detected.
 */
export async function createResultLearning(
  workspaceId: string,
  assetId: string,
  isWinner: boolean,
): Promise<void> {
  const [asset] = await db
    .select()
    .from(generatedAssets)
    .where(eq(generatedAssets.id, assetId))
    .limit(1);

  if (!asset) return;

  const [result] = await db
    .select()
    .from(adResults)
    .where(eq(adResults.assetId, assetId))
    .orderBy(desc(adResults.pulledAt))
    .limit(1);

  const roas = parseFloat(result?.roas?.toString() || "0");
  const thumbstop = parseFloat(result?.thumbstopRate?.toString() || "0");

  const learningText = await tracedCall(
    "result-learning-generation",
    async () => {
      const prompt = `An ad ${isWinner ? "won" : "underperformed"}. Convert this into a concise, actionable learning.

Asset details:
- Format: ${asset.formatKey || asset.type}
- Headline: ${asset.headline || "N/A"}
- Body: ${asset.bodyCopy || "N/A"}

Performance:
- ROAS: ${roas}
- Thumbstop rate: ${thumbstop}
- ${isWinner ? "This is a WINNER — above 1.5x account average ROAS" : "This underperformed — below 0.5x account average ROAS"}

Write ONE sentence that captures the learning. Example patterns:
- "morning-routine hooks beat ingredient hooks 2 to 1"
- "billboard format with question headlines has 2.1x ROAS"
- "creator-led UGC with pain-point hooks outperforms feature-led by 3x"

Learning:`;

      return callClaude(prompt, {
        traceName: "result-learning",
        model: "haiku",
        temperature: 0.3,
        maxTokens: 100,
      });
    },
    { input: { assetId, isWinner } },
  );

  await db.insert(learnings).values({
    workspaceId,
    source: "result",
    text: learningText.trim(),
    category: asset.formatKey || asset.type,
    relatedAssetId: assetId,
    weight: isWinner ? 3 : 1,
  });
}

/**
 * Retrieve the most relevant learnings for a given context using
 * pgvector similarity search over the text embeddings.
 */
export async function getRelevantLearnings(
  workspaceId: string,
  contextText: string,
  limit = 10,
) {
  // For now, return recent learnings weighted by importance.
  // In production, generate an embedding of contextText and do vector search.
  return db
    .select({
      text: learnings.text,
      category: learnings.category,
      source: learnings.source,
      weight: learnings.weight,
    })
    .from(learnings)
    .where(eq(learnings.workspaceId, workspaceId))
    .orderBy(desc(learnings.weight), desc(learnings.createdAt))
    .limit(limit);
}

/**
 * When a creative is detected as a winner, automatically spawn variations.
 * Same hook, different creator, format, or opening.
 */
export async function spawnWinnerVariations(
  workspaceId: string,
  winnerAssetId: string,
): Promise<string[]> {
  const [winner] = await db
    .select()
    .from(generatedAssets)
    .where(eq(generatedAssets.id, winnerAssetId))
    .limit(1);

  if (!winner) return [];

  // Find the campaign
  if (!winner.campaignId) return [];
  const [campaign] = await db
    .select()
    .from(campaigns)
    .where(eq(campaigns.id, winner.campaignId))
    .limit(1);

  if (!campaign) return [];

  // Generate variation concepts
  const variationPrompt = `A winning ad has been detected. Generate 3 variations that keep the same hook pattern but vary the execution.

Winner:
- Format: ${winner.formatKey}
- Headline: ${winner.headline}
- Body: ${winner.bodyCopy}

Generate 3 variations as JSON:
{{
  "variations": [
    {{
      "formatKey": "different format from winner",
      "headline": "new headline using same hook pattern",
      "bodyCopy": "new body copy",
      "rationale": "why this variation"
    }}
  ]
}}

Rules:
- Keep the same hook PATTERN (e.g., if winner used a question, variation uses a question)
- Use different formats where possible
- Vary the opening line but keep the same angle
- Make each variation feel distinct`;

  const variationResult = await callClaude(variationPrompt, {
    traceName: "winner-variation-generation",
    model: "sonnet",
    temperature: 0.8,
    systemPrompt: "Respond with valid JSON only.",
  });

  const cleaned = variationResult.replace(/```json?\n?/g, "").replace(/```$/g, "").trim();
  const parsed = JSON.parse(cleaned) as {
    variations: Array<{
      formatKey: string;
      headline: string;
      bodyCopy: string;
      rationale: string;
    }>;
  };

  // Create new concepts and queue generation
  const newAssetIds: string[] = [];
  for (const variation of parsed.variations) {
    const [concept] = await db
      .insert(campaignConcepts)
      .values({
        campaignId: winner.campaignId!,
        angle: "winner_variation",
        hook: winner.headline || "",
        formatKey: variation.formatKey,
        headline: variation.headline,
        bodyCopy: variation.bodyCopy,
        status: "pending",
      })
      .returning();

    // Queue static ad generation for the variation
    await getQueue("generateAd").add("generate-variation", {
      conceptId: concept.id,
      workspaceId,
      userId: campaign.approvedById,
      brandProfileId: campaign.brandProfileId,
      variantCount: 1,
    });

    newAssetIds.push(concept.id);
  }

  // Save a learning about the spawning
  await db.insert(learnings).values({
    workspaceId,
    source: "result",
    text: `Winner "${winner.headline}" spawned ${parsed.variations.length} variations with different formats and openings.`,
    category: winner.formatKey || "winner_variation",
    relatedAssetId: winnerAssetId,
    weight: 2,
  });

  return newAssetIds;
}

/**
 * Get all learnings for a workspace (for display).
 */
export async function getWorkspaceLearnings(workspaceId: string, limit = 50) {
  return db
    .select()
    .from(learnings)
    .where(eq(learnings.workspaceId, workspaceId))
    .orderBy(desc(learnings.weight), desc(learnings.createdAt))
    .limit(limit);
}
