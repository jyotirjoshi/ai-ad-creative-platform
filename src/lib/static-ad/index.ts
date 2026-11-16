/**
 * Static Ad Generator (Feature 6) — generates ads with Qwen-Image via ComfyUI.
 * The LLM writes headline and layout copy, then the image model renders it
 * with the product cut-out and text rendered inside the image.
 */

import { db } from "@/lib/db";
import { generatedAssets, campaignConcepts, brandProfiles } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { callClaudeJSON } from "@/lib/ai/claude";
import { buildStaticAdWorkflow, runComfyWorkflow } from "@/lib/image/comfyui";
import { saveImage } from "@/lib/image/storage";
import { chargeCredits, refundCredits } from "@/lib/billing/credits";
import { tracedCall } from "@/lib/tracing/langfuse";

const COPY_PROMPT = `You are an ad copywriter. Write ad copy for a static ad based on the following brief.

Brand: {brand}
Product: {product}
Value Props: {valueProps}
Tone: {tone}
Persona: {persona}
Angle: {angle}
Hook: {hook}
Format: {format}
Format Fields: {fields}

Return JSON:
{{
  "headline": "The main headline text rendered on the image (max 7 words)",
  "bodyCopy": "Secondary text rendered on the image (max 15 words)",
  "imagePrompt": "Detailed prompt for the image generation model describing the visual layout. Include brand colors, product placement, and text positioning. The text '{headline}' and '{bodyCopy}' must be rendered as readable text in the image.",
  "negativePrompt": "What to avoid in the image"
}}

Rules:
- The headline must be punchy and fit the format
- The imagePrompt should explicitly describe where text goes
- Reference brand colors by hex value
- Make it feel native to the format, not like a traditional ad`;

export async function generateStaticAd(
  conceptId: string,
  workspaceId: string,
  userId: string,
  brandProfileId: string,
  variantCount = 3,
): Promise<string[]> {
  // Charge credits
  const totalCost = 3 * variantCount; // CREDIT_COSTS.static_ad_variant = 3
  await chargeCredits(userId, workspaceId, "static_ad_variant", conceptId);

  try {
    // Load concept and brand profile
    const [concept] = await db
      .select()
      .from(campaignConcepts)
      .where(eq(campaignConcepts.id, conceptId))
      .limit(1);

    if (!concept) throw new Error("Concept not found");

    const [brandProfile] = await db
      .select()
      .from(brandProfiles)
      .where(eq(brandProfiles.id, brandProfileId))
      .limit(1);

    if (!brandProfile) throw new Error("Brand profile not found");

    const formatKey = concept.formatKey;
    const productImage = (brandProfile.productImages as string[])?.[0] || "";

    // Generate copy for this concept
    const copyResult = await tracedCall(
      "static-ad-copy-generation",
      async () => {
        return callClaudeJSON<{
          headline: string;
          bodyCopy: string;
          imagePrompt: string;
          negativePrompt: string;
        }>(COPY_PROMPT
          .replace("{brand}", brandProfile.name)
          .replace("{product}", JSON.stringify(brandProfile.products?.[0] || {}))
          .replace("{valueProps}", JSON.stringify(brandProfile.valueProps))
          .replace("{tone}", JSON.stringify(brandProfile.toneWords))
          .replace("{persona}", concept.angle)
          .replace("{angle}", concept.angle)
          .replace("{hook}", concept.hook || "")
          .replace("{format}", formatKey)
          .replace("{fields}", `${concept.headline || ""} ${concept.bodyCopy || ""}`),
          {
            traceName: "static-ad-copy",
            model: "sonnet",
            temperature: 0.8,
            metadata: { conceptId, formatKey },
          },
        );
      },
    );

    // Generate multiple variants with different seeds
    const assetIds: string[] = [];

    for (let i = 0; i < variantCount; i++) {
      const seed = Math.floor(Math.random() * 1000000);

      // Build the ComfyUI workflow
      const palette = brandProfile.palette as { hex: string }[];
      const brandColor = palette?.[0]?.hex || "#ffffff";

      const workflow = buildStaticAdWorkflow({
        prompt: `${copyResult.imagePrompt}. Brand color: ${brandColor}. Include the text "${copyResult.headline}" as large readable text. Include the text "${copyResult.bodyCopy}" as smaller text.`,
        negativePrompt: copyResult.negativePrompt,
        width: 1080,
        height: 1080,
        seed,
        steps: 20,
        cfgScale: 7,
      });

      // Run the workflow
      const result = await runComfyWorkflow(workflow);

      if (result.images.length === 0) {
        throw new Error("No images returned from ComfyUI");
      }

      // Download and save the image
      const imageResponse = await fetch(result.images[0].url);
      const imageBuffer = Buffer.from(await imageResponse.arrayBuffer());
      const filename = `${nanoid()}.png`;
      const imageUrl = await saveImage(imageBuffer, workspaceId, "static-ads", filename);

      // Save the asset
      const [asset] = await db
        .insert(generatedAssets)
        .values({
          workspaceId,
          campaignId: concept.campaignId,
          conceptId,
          type: "static_ad",
          status: "ready",
          formatKey,
          headline: copyResult.headline,
          bodyCopy: copyResult.bodyCopy,
          imageUrl,
          metadata: { seed, variantIndex: i },
        })
        .returning();

      assetIds.push(asset.id);
    }

    // Update concept status
    await db
      .update(campaignConcepts)
      .set({ status: "generated" })
      .where(eq(campaignConcepts.id, conceptId));

    return assetIds;
  } catch (err) {
    await refundCredits(userId, workspaceId, "static_ad_variant", conceptId);
    throw err;
  }
}
