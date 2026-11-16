/**
 * Meta Ad Library API (Feature 2) — pulls competitor ads and organic posts.
 * Stores each with start date and flags long-running ads as likely winners.
 */

import { db } from "@/lib/db";
import { adRadarItems, adRadarTags } from "@/lib/db/schema";
import { eq, sql, desc, and, ilike } from "drizzle-orm";

const BASE_URL = "https://graph.facebook.com/v21.0";

export interface AdLibraryParams {
  searchTerm: string;
  adType?: "ALL" | "POLITICAL_AND_ISSUE_ADS" | "POLITICAL_AND_ISSUE_ADS_MERGED";
  adActiveStatus?: "ACTIVE" | "INACTIVE" | "ALL";
  countries?: string[];
  adReachedCountries?: string[];
  mediaType?: "ALL" | "IMAGE" | "VIDEO" | "MEME" | "NONE";
  limit?: number;
  after?: string; // pagination cursor
}

export interface AdLibraryAd {
  id: string;
  archiveId: string;
  adDeliveryType: string;
  adCreatives: {
    body: string;
    linkDescription: string;
    caption: string;
    title: string;
    image_url?: string;
    video_url?: string;
  }[];
  adCreationTime: string;
  adSnapshotUrls: string[];
  adBody: string;
  bylines: string;
  currency: string;
  pageId: string;
  pageName: string;
  publisherPlatform: string[];
  startDate: string;
  endDate: string | null;
  activeStatus: string;
}

/**
 * Fetch ads from Meta Ad Library API.
 */
export async function fetchAdLibraryAds(
  params: AdLibraryParams,
): Promise<{ ads: AdLibraryAd[]; nextCursor?: string }> {
  const accessToken = process.env.META_AD_LIBRARY_ACCESS_TOKEN;
  if (!accessToken) throw new Error("META_AD_LIBRARY_ACCESS_TOKEN not set");

  const searchParams = new URLSearchParams({
    access_token: accessToken,
    q: params.searchTerm,
    ad_type: "ALL",
    ad_active_status: params.adActiveStatus || "ALL",
    ad_reached_countries: JSON.stringify(
      params.adReachedCountries || ["US"],
    ),
    media_type: params.mediaType || "ALL",
    limit: String(params.limit || 25),
    fields: JSON.stringify([
      "id",
      "archive_id",
      "ad_delivery_type",
      "ad_creatives",
      "ad_creation_time",
      "ad_snapshot_urls",
      "ad_body",
      "bylines",
      "currency",
      "page_id",
      "page_name",
      "publisher_platform",
      "start_date",
      "end_date",
      "active_status",
    ]),
  });

  if (params.after) {
    searchParams.set("after", params.after);
  }

  const url = `${BASE_URL}/ads_library?${searchParams}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Meta Ad Library API error: ${response.status} ${await response.text()}`);
  }

  const data = await response.json();
  return {
    ads: (data.data || []) as AdLibraryAd[],
    nextCursor: data.paging?.cursors?.after,
  };
}

/**
 * Determine if an ad is a likely winner based on days running.
 * Ads running 30+ days are flagged as likely winners.
 */
export function flagLikelyWinners(ad: AdLibraryAd): boolean {
  if (!ad.startDate || ad.activeStatus !== "ACTIVE") return false;
  const start = new Date(ad.startDate);
  const now = new Date();
  const daysRunning = Math.floor(
    (now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24),
  );
  return daysRunning >= 30;
}

/**
 * Store fetched ads in the database with embeddings.
 */
export async function storeAdRadarItems(
  workspaceId: string,
  ads: AdLibraryAd[],
): Promise<number> {
  let stored = 0;
  for (const ad of ads) {
    // Extract text and image from ad creatives
    const creative = ad.adCreatives?.[0];
    const bodyText = creative?.body || ad.adBody || "";
    const imageUrl = creative?.image_url || "";
    const videoUrl = creative?.video_url || "";
    const hook = bodyText.split("\n")[0]?.slice(0, 200) || "";

    const isWinner = flagLikelyWinners(ad);
    const startDate = ad.startDate ? new Date(ad.startDate) : null;
    const daysRunning = startDate
      ? Math.floor((Date.now() - startDate.getTime()) / (1000 * 60 * 60 * 24))
      : null;

    const [inserted] = await db
      .insert(adRadarItems)
      .values({
        workspaceId,
        brandName: ad.pageName,
        metaAdLibraryId: ad.id,
        platform: "meta",
        adFormat: videoUrl ? "video" : "image",
        hook,
        bodyText,
        imageUrl,
        videoUrl,
        startDate,
        endDate: ad.endDate ? new Date(ad.endDate) : null,
        isActive: ad.activeStatus === "ACTIVE",
        daysRunning,
        isLikelyWinner: isWinner,
        metadata: {
          pageId: ad.pageId,
          publisherPlatforms: ad.publisherPlatform,
          bylines: ad.bylines,
        },
      })
      .returning();

    // Extract tags from body text (simple keyword extraction)
    const tags = extractTags(bodyText);
    if (tags.length > 0) {
      await db.insert(adRadarTags).values(
        tags.map((tag) => ({ adRadarId: inserted.id, tag })),
      );
    }

    stored++;
  }
  return stored;
}

function extractTags(text: string): string[] {
  const tagPatterns = [
    /\b(free shipping|discount|sale|limited time|new arrival|best seller)\b/gi,
    /\b(before and after|transformation|results|guarantee)\b/gi,
    /\b(how to|why you need|stop scrolling|wait for it)\b/gi,
  ];
  const tags = new Set<string>();
  for (const pattern of tagPatterns) {
    const matches = text.matchAll(pattern);
    for (const m of matches) {
      tags.add(m[0].toLowerCase());
    }
  }
  return [...tags].slice(0, 10);
}

/**
 * Search the ad radar library by brand, format, or hook.
 */
export async function searchAdRadar(
  workspaceId: string,
  filters: {
    brandName?: string;
    format?: string;
    hookQuery?: string;
    onlyWinners?: boolean;
  },
) {
  const conditions = [eq(adRadarItems.workspaceId, workspaceId)];

  if (filters.brandName) {
    conditions.push(ilike(adRadarItems.brandName, `%${filters.brandName}%`));
  }
  if (filters.format) {
    conditions.push(eq(adRadarItems.adFormat, filters.format));
  }
  if (filters.onlyWinners) {
    conditions.push(eq(adRadarItems.isLikelyWinner, true));
  }

  return db
    .select()
    .from(adRadarItems)
    .where(and(...conditions))
    .orderBy(desc(adRadarItems.createdAt))
    .limit(100);
}

/**
 * Find similar ads using pgvector similarity search.
 */
export async function findSimilarAds(
  workspaceId: string,
  embedding: number[],
  limit = 10,
) {
  return db
    .select({
      id: adRadarItems.id,
      brandName: adRadarItems.brandName,
      hook: adRadarItems.hook,
      bodyText: adRadarItems.bodyText,
      imageUrl: adRadarItems.imageUrl,
      isLikelyWinner: adRadarItems.isLikelyWinner,
      similarity: sql<number>`1 - (${adRadarItems.embedding} <=> ${JSON.stringify(embedding)}::vector)`,
    })
    .from(adRadarItems)
    .where(eq(adRadarItems.workspaceId, workspaceId))
    .orderBy(sql`${adRadarItems.embedding} <=> ${JSON.stringify(embedding)}::vector`)
    .limit(limit);
}
