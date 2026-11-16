/**
 * Brand Learning (Feature 1) — Orchestration.
 * Crawls site → extracts text/images/colors → removes backgrounds → Claude extracts profile.
 */

import { db } from "@/lib/db";
import { brandProfiles } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { crawlSite, extractProductImages, extractColors, type CrawlResult } from "@/lib/crawlers/crawl4ai";
import { batchRemoveBackground } from "@/lib/image/rembg";
import { saveImage } from "@/lib/image/storage";
import { extractBrandProfile, updateBrandProfile } from "./extractor";
import { chargeCredits, refundCredits } from "@/lib/billing/credits";

export async function startBrandLearning(
  userId: string,
  workspaceId: string,
  url: string,
): Promise<string> {
  // Create a pending profile
  const [profile] = await db
    .insert(brandProfiles)
    .values({
      workspaceId,
      name: url,
      url,
      status: "crawling",
    })
    .returning();

  // Charge credits
  await chargeCredits(userId, workspaceId, "brand_learn", profile.id);

  return profile.id;
}

export async function processBrandLearning(
  profileId: string,
  userId: string,
  workspaceId: string,
  url: string,
): Promise<void> {
  try {
    // Step 1: Crawl the site
    await updateBrandProfile(profileId, { status: "crawling" });
    const crawlResults: CrawlResult[] = await crawlSite(url, {
      maxPages: 8,
      maxDepth: 2,
    });

    // Step 2: Extract colors and product images
    const colors = extractColors(
      crawlResults.map((r) => r.textContent).join("\n"),
    );

    const productImageUrls = extractProductImages(crawlResults);

    // Step 3: Remove backgrounds from product images
    await updateBrandProfile(profileId, { status: "processing_images" });
    const processedImages = await batchRemoveBackground(productImageUrls, 3);

    // Save processed images and collect URLs
    const savedImageUrls: string[] = [];
    for (const img of processedImages) {
      if (img.buffer.length > 0) {
        const filename = `${nanoid()}.png`;
        const savedUrl = await saveImage(
          img.buffer,
          workspaceId,
          "products",
          filename,
        );
        savedImageUrls.push(savedUrl);
      }
    }

    // Step 4: Claude extraction
    await updateBrandProfile(profileId, { status: "extracting" });
    const extraction = await extractBrandProfile(
      crawlResults,
      colors,
      productImageUrls.map((url) => `Product image from ${url}`),
    );

    // Step 5: Save the profile
    await updateBrandProfile(profileId, {
      name: extraction.name || url,
      products: extraction.products || [],
      valueProps: extraction.valueProps || [],
      toneWords: extraction.toneWords || [],
      palette: extraction.palette || [],
      audience: extraction.audience || [],
      productImages: savedImageUrls,
      rawExtraction: { crawlResults: crawlResults.length, colors },
      status: "complete",
    });
  } catch (err) {
    // Refund credits on failure
    await refundCredits(userId, workspaceId, "brand_learn", profileId);
    await updateBrandProfile(profileId, {
      status: "failed",
    });
    throw err;
  }
}
