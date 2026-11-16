/**
 * Remix Anything (Feature 7) — takes an ad from Radar, a link, or upload.
 * A vision model describes the layout, hook, and style.
 * Qwen-Image-Edit rebuilds it for the user's brand.
 */

import { db } from "@/lib/db";
import { generatedAssets, brandProfiles } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { callClaude, callClaudeJSON } from "@/lib/ai/claude";
import { buildRemixWorkflow, runComfyWorkflow } from "@/lib/image/comfyui";
import { saveImage } from "@/lib/image/storage";
import { chargeCredits, refundCredits } from "@/lib/billing/credits";
import { tracedCall } from "@/lib/tracing/langfuse";
import { anthropic } from "@/lib/ai/claude";
import Anthropic from "@anthropic-ai/sdk";

const VISION_PROMPT = `Analyze this ad creative and extract its structure. Return JSON with:
{{
  "layout": "Description of the visual layout",
  "hook": "The main attention-grabbing element or text",
  "style": "Visual style description (colors, fonts, mood)",
  "colorPalette": ["#hex1", "#hex2", ...],
  "textElements": [
    {{ "text": "the actual text", "position": "top/bottom/center", "fontSize": "large/medium/small" }}
  ],
  "imageElements": "Description of any images or product shots",
  "format": "The ad format type (meme, billboard, tweet, etc.)"
}}

Focus on the STRUCTURE and IDEA, not the specific brand. We want to copy the concept, not the branding.`;

/**
 * Analyze an ad image using Claude's vision capabilities.
 */
export async function analyzeAdImage(
  imageUrl: string,
): Promise<AdAnalysis> {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  return tracedCall(
    "remix-vision-analysis",
    async () => {
      // Fetch the image
      const imageResponse = await fetch(imageUrl);
      const imageBuffer = Buffer.from(await imageResponse.arrayBuffer());
      const base64 = imageBuffer.toString("base64");
      const mediaType = imageUrl.endsWith(".png") ? "image/png" : "image/jpeg";

      const response = await client.messages.create({
        model: "claude-sonnet-4-20250514",
        max_tokens: 2048,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image",
                source: { type: "base64", media_type: mediaType, data: base64 },
              },
              {
                type: "text",
                text: VISION_PROMPT,
              },
            ],
          },
        ],
      });

      const text = response.content
        .filter((b) => b.type === "text")
        .map((b) => ("text" in b ? b.text : ""))
        .join("");

      const cleaned = text.replace(/```json?\n?/g, "").replace(/```$/g, "").trim();
      return JSON.parse(cleaned) as AdAnalysis;
    },
    { input: imageUrl, model: "claude-sonnet-4-20250514" },
  );
}

export interface AdAnalysis {
  layout: string;
  hook: string;
  style: string;
  colorPalette: string[];
  textElements: Array<{ text: string; position: string; fontSize: string }>;
  imageElements: string;
  format: string;
}

const REMIX_PROMPT = `You are rebuilding an ad concept for a different brand. Take the structure of the original ad and adapt it for the new brand.

Original Ad Analysis:
{analysis}

New Brand: {brand}
New Brand Products: {products}
New Brand Tone: {tone}
New Brand Colors: {colors}
New Brand Product Image: {productImage}

Return JSON:
{{
  "headline": "New headline adapted for this brand (same structure, different content)",
  "bodyCopy": "New body copy",
  "imagePrompt": "Detailed prompt for Qwen-Image-Edit to generate the remixed ad. Describe the full layout with the new brand's colors and product. Render the text '{headline}' and '{bodyCopy}' as readable text.",
  "negativePrompt": "What to avoid"
}}

Rules:
- Copy the IDEA and STRUCTURE, not the original brand's name or exact text
- Use the new brand's colors and tone
- Keep the same hook pattern (e.g., if original was a question, new one is a question)
- Make it feel native to the new brand`;

/**
 * Remix an ad for the user's brand.
 */
export async function remixAd(
  sourceImageUrl: string,
  workspaceId: string,
  userId: string,
  brandProfileId: string,
): Promise<string> {
  await chargeCredits(userId, workspaceId, "remix_ad");

  try {
    // Step 1: Analyze the source ad
    const analysis = await analyzeAdImage(sourceImageUrl);

    // Step 2: Load brand profile
    const [brandProfile] = await db
      .select()
      .from(brandProfiles)
      .where(eq(brandProfiles.id, brandProfileId))
      .limit(1);

    if (!brandProfile) throw new Error("Brand profile not found");

    // Step 3: Generate remixed copy
    const remixResult = await callClaudeJSON<{
      headline: string;
      bodyCopy: string;
      imagePrompt: string;
      negativePrompt: string;
    }>(REMIX_PROMPT
      .replace("{analysis}", JSON.stringify(analysis, null, 2))
      .replace("{brand}", brandProfile.name)
      .replace("{products}", JSON.stringify(brandProfile.products))
      .replace("{tone}", JSON.stringify(brandProfile.toneWords))
      .replace("{colors}", JSON.stringify(brandProfile.palette))
      .replace("{productImage}", (brandProfile.productImages as string[])?.[0] || ""),
      {
        traceName: "remix-copy-generation",
        model: "sonnet",
        temperature: 0.7,
        metadata: { sourceFormat: analysis.format },
      },
    );

    // Step 4: Generate the remixed image with Qwen-Image-Edit
    const workflow = buildRemixWorkflow(sourceImageUrl, {
      prompt: `${remixResult.imagePrompt}. Render the text "${remixResult.headline}" as large readable text. Render "${remixResult.bodyCopy}" as smaller text.`,
      negativePrompt: remixResult.negativePrompt,
      width: 1080,
      height: 1080,
      steps: 25,
      cfgScale: 7.5,
    });

    const result = await runComfyWorkflow(workflow);

    if (result.images.length === 0) {
      throw new Error("No images returned from ComfyUI");
    }

    // Save the image
    const imageResponse = await fetch(result.images[0].url);
    const imageBuffer = Buffer.from(await imageResponse.arrayBuffer());
    const filename = `${nanoid()}.png`;
    const imageUrl = await saveImage(imageBuffer, workspaceId, "remix", filename);

    // Save the asset
    const [asset] = await db
      .insert(generatedAssets)
      .values({
        workspaceId,
        type: "remix",
        status: "ready",
        formatKey: analysis.format,
        headline: remixResult.headline,
        bodyCopy: remixResult.bodyCopy,
        imageUrl,
        metadata: {
          sourceUrl: sourceImageUrl,
          sourceAnalysis: analysis,
        },
      })
      .returning();

    return asset.id;
  } catch (err) {
    await refundCredits(userId, workspaceId, "remix_ad");
    throw err;
  }
}
