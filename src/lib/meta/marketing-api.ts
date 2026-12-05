/**
 * Bulk Meta Launch (Feature 12) — creates campaigns, ad sets, and ads
 * through the Meta Marketing API. Records IDs so results can be matched.
 */

import { db } from "@/lib/db";
import { metaLaunches, generatedAssets, campaigns } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { chargeCredits } from "@/lib/billing/credits";

const GRAPH_URL = "https://graph.facebook.com/v21.0";

export interface MetaLaunchInput {
  workspaceId: string;
  campaignId: string;
  userId: string;
  budgetDaily: number;
  adAccountCurrency?: string;
}

export interface MetaAdSpec {
  assetId: string;
  headline: string;
  bodyText: string;
  imageUrl: string;
  videoUrl?: string;
  callToAction?: string;
  linkUrl: string;
}

/**
 * Launch a batch of approved ads on Meta.
 * Creates: Campaign → Ad Set(s) → Ad(s)
 */
export async function bulkMetaLaunch(input: MetaLaunchInput): Promise<string> {
  const accessToken = process.env.META_MARKETING_ACCESS_TOKEN;
  const adAccountId = process.env.META_MARKETING_AD_ACCOUNT_ID;
  if (!accessToken || !adAccountId) {
    throw new Error("Meta Marketing API credentials not configured");
  }

  // Load the campaign and its approved assets
  const [campaign] = await db
    .select()
    .from(campaigns)
    .where(eq(campaigns.id, input.campaignId))
    .limit(1);

  if (!campaign) throw new Error("Campaign not found");

  const approvedAssets = await db
    .select()
    .from(generatedAssets)
    .where(eq(generatedAssets.campaignId, input.campaignId))
    .limit(50);

  const readyAssets = approvedAssets.filter((a) => a.status === "approved");
  if (readyAssets.length === 0) {
    throw new Error("No approved assets to launch");
  }

  // Create a launch record
  const [launch] = await db
    .insert(metaLaunches)
    .values({
      workspaceId: input.workspaceId,
      campaignId: input.campaignId,
      budgetDaily: input.budgetDaily.toString(),
      status: "launching",
    })
    .returning();

  try {
    // Step 1: Create the Meta campaign
    const metaCampaign = await createMetaCampaign(
      adAccountId,
      accessToken,
      campaign.name,
      input.budgetDaily,
    );

    // Step 2: Create an ad set
    const adSet = await createMetaAdSet(
      adAccountId,
      accessToken,
      metaCampaign.id,
      input.budgetDaily,
    );

    // Step 3: Create ads for each asset
    const adIds: Record<string, string> = {};
    for (const asset of readyAssets) {
      const ad = await createMetaAd(
        adAccountId,
        accessToken,
        adSet.id,
        {
          assetId: asset.id,
          headline: asset.headline || "Untitled",
          bodyText: asset.bodyCopy || "",
          imageUrl: asset.imageUrl || "",
          videoUrl: asset.videoUrl || undefined,
          linkUrl: (campaign.metadata as { linkUrl?: string } | null)?.linkUrl || "https://example.com",
        },
      );

      adIds[asset.id] = ad.id;

      // Update asset with Meta IDs
      await db
        .update(generatedAssets)
        .set({
          metaAdId: ad.id,
          metaAdsetId: adSet.id,
          metaCampaignId: metaCampaign.id,
          status: "published",
          updatedAt: new Date(),
        })
        .where(eq(generatedAssets.id, asset.id));
    }

    // Update the launch record
    await db
      .update(metaLaunches)
      .set({
        metaCampaignId: metaCampaign.id,
        metaAdSetIds: [adSet.id],
        metaAdIds: adIds,
        status: "launched",
        launchedAt: new Date(),
      })
      .where(eq(metaLaunches.id, launch.id));

    // Update campaign with Meta ID
    await db
      .update(campaigns)
      .set({ metaCampaignId: metaCampaign.id })
      .where(eq(campaigns.id, input.campaignId));

    return launch.id;
  } catch (err) {
    await db
      .update(metaLaunches)
      .set({ status: "failed" })
      .where(eq(metaLaunches.id, launch.id));
    throw err;
  }
}

async function createMetaCampaign(
  adAccountId: string,
  accessToken: string,
  name: string,
  budgetDaily: number,
) {
  const response = await fetch(`${GRAPH_URL}/${adAccountId}/campaigns`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name,
      objective: "OUTCOME_ENGAGEMENT",
      status: "PAUSED",
      daily_budget: Math.round(budgetDaily * 100),
      buying_type: "AUCTION",
      access_token: accessToken,
    }),
  });

  if (!response.ok) {
    throw new Error(`Meta campaign creation failed: ${await response.text()}`);
  }

  return response.json() as Promise<{ id: string }>;
}

async function createMetaAdSet(
  adAccountId: string,
  accessToken: string,
  campaignId: string,
  budgetDaily: number,
) {
  const response = await fetch(`${GRAPH_URL}/${adAccountId}/adsets`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: `${campaignId}_adset`,
      campaign_id: campaignId,
      daily_budget: Math.round(budgetDaily * 100),
      optimization_goal: "LINK_CLICKS",
      billing_event: "IMPRESSIONS",
      targeting: {
        geo_locations: { countries: ["US"] },
        age_min: 18,
        age_max: 65,
      },
      status: "ACTIVE",
      access_token: accessToken,
    }),
  });

  if (!response.ok) {
    throw new Error(`Meta adset creation failed: ${await response.text()}`);
  }

  return response.json() as Promise<{ id: string }>;
}

async function createMetaAd(
  adAccountId: string,
  accessToken: string,
  adSetId: string,
  spec: MetaAdSpec,
) {
  const creative: Record<string, unknown> = {
    name: `creative_${spec.assetId}`,
  };

  if (spec.videoUrl) {
    creative.object_story_spec = {
      video_data: {
        video_url: spec.videoUrl,
        message: spec.bodyText,
        title: spec.headline,
        image_url: spec.imageUrl,
      },
    };
  } else {
    creative.object_story_spec = {
      link_data: {
        link: spec.linkUrl,
        message: spec.bodyText,
        name: spec.headline,
        image_url: spec.imageUrl,
        call_to_action: {
          type: spec.callToAction || "SHOP_NOW",
        },
      },
    };
  }

  // Create the ad creative first
  const creativeRes = await fetch(`${GRAPH_URL}/${adAccountId}/adcreatives`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...creative,
      access_token: accessToken,
    }),
  });

  if (!creativeRes.ok) {
    throw new Error(`Meta creative creation failed: ${await creativeRes.text()}`);
  }

  const creativeData = await creativeRes.json();

  // Create the ad
  const adRes = await fetch(`${GRAPH_URL}/${adAccountId}/ads`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: `ad_${spec.assetId}`,
      adset_id: adSetId,
      creative: { creative_id: creativeData.id },
      status: "ACTIVE",
      access_token: accessToken,
    }),
  });

  if (!adRes.ok) {
    throw new Error(`Meta ad creation failed: ${await adRes.text()}`);
  }

  return adRes.json() as Promise<{ id: string }>;
}
