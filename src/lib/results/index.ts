/**
 * Results and Winner Detection (Feature 13).
 * A scheduled job pulls insights per creative via the Meta Insights API.
 * Computes thumbstop rate, hold rate, CPA, ROAS, and compares against account average.
 * Winners/losers are flagged by configurable rules.
 */

import { db } from "@/lib/db";
import { adResults, generatedAssets } from "@/lib/db/schema";
import { eq, sql, and, desc } from "drizzle-orm";

const GRAPH_URL = "https://graph.facebook.com/v21.0";

export interface WinnerRule {
  metric: "roas" | "cpa" | "thumbstopRate" | "holdRate";
  operator: ">" | "<" | ">=" | "<=";
  multiplier: number; // relative to account average, e.g. 1.5 = 150% of avg
}

export const DEFAULT_WINNER_RULE: WinnerRule = {
  metric: "roas",
  operator: ">",
  multiplier: 1.5,
};

export const DEFAULT_LOSER_RULE: WinnerRule = {
  metric: "roas",
  operator: "<",
  multiplier: 0.5,
};

/**
 * Pull insights for all active Meta ads in a workspace.
 * Called by a BullMQ scheduled job.
 */
export async function pullAdInsights(workspaceId: string): Promise<number> {
  const accessToken = process.env.META_MARKETING_ACCESS_TOKEN;
  const adAccountId = process.env.META_MARKETING_AD_ACCOUNT_ID;
  if (!accessToken || !adAccountId) {
    throw new Error("Meta Marketing API credentials not configured");
  }

  // Get all assets with Meta ad IDs
  const assets = await db
    .select()
    .from(generatedAssets)
    .where(
      and(
        eq(generatedAssets.workspaceId, workspaceId),
        sql`${generatedAssets.metaAdId} IS NOT NULL`,
      ),
    );

  let pulled = 0;
  for (const asset of assets) {
    if (!asset.metaAdId) continue;

    try {
      const insights = await fetchInsights(asset.metaAdId, accessToken);
      const computed = computeMetrics(insights);

      // Save results
      await db.insert(adResults).values({
        assetId: asset.id,
        metaAdId: asset.metaAdId,
        metaCampaignId: asset.metaCampaignId,
        spend: String(insights.spend),
        impressions: insights.impressions,
        reach: insights.reach,
        clicks: insights.clicks,
        thumbstopRate: String(computed.thumbstopRate),
        holdRate: String(computed.holdRate),
        cpa: String(computed.cpa),
        roas: String(computed.roas),
        pulledAt: new Date(),
      });

      pulled++;
    } catch {
      // Skip assets that fail
    }
  }

  // After pulling all, compute winners and losers
  await detectWinnersAndLosers(workspaceId);

  return pulled;
}

interface RawInsights {
  spend: string;
  impressions: number;
  reach: number;
  clicks: number;
  video30sWatchedActions: number;
  purchases: number;
  purchaseValue: number;
}

async function fetchInsights(
  adId: string,
  accessToken: string,
): Promise<RawInsights & { spend: string; impressions: number; reach: number; clicks: number; video30sWatchedActions: number; purchases: number; purchaseValue: number }> {
  const params = new URLSearchParams({
    access_token: accessToken,
    fields: "spend,impressions,reach,clicks,actions,action_values",
    date_preset: "last_7d",
  });

  const response = await fetch(`${GRAPH_URL}/${adId}/insights?${params}`);
  if (!response.ok) {
    throw new Error(`Meta insights error: ${response.status}`);
  }

  const data = await response.json();
  const row = data.data?.[0] || {};

  const video30s = (row.actions || []).find((a: { action_type: string }) => a.action_type === "video_view_30s")?.value || 0;
  const purchases = (row.actions || []).find((a: { action_type: string }) => a.action_type === "purchase")?.value || 0;
  const purchaseValue = (row.action_values || []).find((a: { action_type: string }) => a.action_type === "purchase")?.value || 0;

  return {
    spend: row.spend || "0",
    impressions: parseInt(row.impressions || "0"),
    reach: parseInt(row.reach || "0"),
    clicks: parseInt(row.clicks || "0"),
    video30sWatchedActions: video30s,
    purchases,
    purchaseValue,
  };
}

interface ComputedMetrics {
  thumbstopRate: number; // 3-second views / impressions (stop the scroll)
  holdRate: number; // 30s views / 3-second views (did they stay?)
  cpa: number; // spend / purchases
  roas: number; // purchase value / spend
}

function computeMetrics(insights: RawInsights & { video30sWatchedActions: number; purchases: number; purchaseValue: number }): ComputedMetrics {
  const spend = parseFloat(insights.spend || "0");
  const impressions = insights.impressions || 0;

  // Thumbstop rate: how many people stopped scrolling (3-sec view / impressions)
  // Using reach as a proxy for 3-sec views when direct metric isn't available
  const thumbstopRate = impressions > 0 ? insights.reach / impressions : 0;

  // Hold rate: how many watched 30s out of those who stopped
  const holdRate = insights.reach > 0 ? insights.video30sWatchedActions / insights.reach : 0;

  // CPA: cost per acquisition
  const cpa = insights.purchases > 0 ? spend / insights.purchases : 0;

  // ROAS: return on ad spend
  const roas = spend > 0 ? insights.purchaseValue / spend : 0;

  return {
    thumbstopRate: parseFloat(thumbstopRate.toFixed(4)),
    holdRate: parseFloat(holdRate.toFixed(4)),
    cpa: parseFloat(cpa.toFixed(2)),
    roas: parseFloat(roas.toFixed(4)),
  };
}

/**
 * Compare each creative against the account average and flag winners/losers.
 */
export async function detectWinnersAndLosers(workspaceId: string): Promise<void> {
  // Get the latest result for each asset — join to filter by workspace
  const latestResults = await db
    .select({
      id: adResults.id,
      assetId: adResults.assetId,
      roas: adResults.roas,
      cpa: adResults.cpa,
      thumbstopRate: adResults.thumbstopRate,
      holdRate: adResults.holdRate,
    })
    .from(adResults)
    .innerJoin(generatedAssets, eq(adResults.assetId, generatedAssets.id))
    .where(eq(generatedAssets.workspaceId, workspaceId))
    .orderBy(desc(adResults.pulledAt))
    .limit(200);

  if (latestResults.length === 0) return;

  // Compute account averages
  const avgRoas = latestResults.reduce((sum, r) => sum + parseFloat(r.roas?.toString() || "0"), 0) / latestResults.length;
  const avgCpa = latestResults.reduce((sum, r) => sum + parseFloat(r.cpa?.toString() || "0"), 0) / latestResults.length;

  // Flag winners and losers
  for (const result of latestResults) {
    const roas = parseFloat(result.roas?.toString() || "0");
    const isWinner = roas > avgRoas * DEFAULT_WINNER_RULE.multiplier;
    const isLoser = roas < avgRoas * DEFAULT_LOSER_RULE.multiplier && roas > 0;

    if (isWinner || isLoser) {
      await db
        .update(adResults)
        .set({
          isWinner,
          isLoser,
          accountAvgRoas: avgRoas.toFixed(4),
        })
        .where(eq(adResults.id, result.id));
    }
  }
}

/**
 * Get results summary for a workspace.
 */
export async function getResultsSummary(workspaceId: string) {
  const results = await db
    .select({
      asset: generatedAssets,
      result: adResults,
    })
    .from(adResults)
    .innerJoin(generatedAssets, eq(adResults.assetId, generatedAssets.id))
    .where(eq(generatedAssets.workspaceId, workspaceId))
    .orderBy(desc(adResults.pulledAt))
    .limit(100);

  return results;
}
