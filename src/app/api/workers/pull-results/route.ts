import { NextRequest, NextResponse } from "next/server";
import { verifyWorkerRequest, unauthorized } from "../_verify";
import { pullAdInsights } from "@/lib/results";
import { createResultLearning, spawnWinnerVariations } from "@/lib/learning-loop";
import { db } from "@/lib/db";
import { adResults, generatedAssets, learnings } from "@/lib/db/schema";
import { eq, and, desc } from "drizzle-orm";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const { valid, body } = await verifyWorkerRequest(req);
  if (!valid) return unauthorized();

  const { workspaceId } = body as { workspaceId: string };

  const pulled = await pullAdInsights(workspaceId);

  // Find new winners in this workspace that don't yet have a learning
  const recentWinners = await db
    .select({ id: adResults.id, assetId: adResults.assetId })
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
    const existing = await db
      .select({ id: learnings.id })
      .from(learnings)
      .where(
        and(
          eq(learnings.relatedAssetId, result.assetId),
          eq(learnings.source, "result"),
        ),
      )
      .limit(1);

    if (existing.length === 0) {
      await createResultLearning(workspaceId, result.assetId, true);
      await spawnWinnerVariations(workspaceId, result.assetId);
    }
  }

  return NextResponse.json({ ok: true, pulled });
}
