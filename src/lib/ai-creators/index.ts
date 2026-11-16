/**
 * AI Creator Studio (Feature 8) — manages AI creator reference sheets.
 * Each creator has a reference sheet (face, outfit, setting) and a saved voice.
 * The same face is reused across videos for consistency.
 */

import { db } from "@/lib/db";
import { aiCreators } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { buildCreatorSheetWorkflow, runComfyWorkflow } from "@/lib/image/comfyui";
import { saveImage } from "@/lib/image/storage";
import { chargeCredits, refundCredits } from "@/lib/billing/credits";
import { tracedCall } from "@/lib/tracing/langfuse";

export interface CreatorSpec {
  name: string;
  description: string;
  gender: string;
  ageRange: string;
  ethnicity: string;
  outfit: string;
  setting: string;
  style: string;
}

const CREATOR_PROMPT_TEMPLATE = `Professional reference sheet photo of a {gender} {ageRange} {ethnicity} person.
Wearing: {outfit}.
Setting: {setting}.
Style: {style}.
Full body shot, front view, neutral expression, studio lighting, high quality.
The face should be clearly visible and consistent for reuse in multiple videos.`;

/**
 * Generate a new AI creator reference sheet using Qwen-Image.
 */
export async function generateCreator(
  workspaceId: string,
  userId: string,
  spec: CreatorSpec,
): Promise<string> {
  await chargeCredits(userId, workspaceId, "creator_sheet");

  try {
    const prompt = CREATOR_PROMPT_TEMPLATE
      .replace("{gender}", spec.gender)
      .replace("{ageRange}", spec.ageRange)
      .replace("{ethnicity}", spec.ethnicity)
      .replace("{outfit}", spec.outfit)
      .replace("{setting}", spec.setting)
      .replace("{style}", spec.style);

    const workflow = buildCreatorSheetWorkflow({
      prompt,
      negativePrompt: "blurry, low quality, distorted face, multiple people, inconsistent",
      width: 1024,
      height: 1024,
      steps: 25,
      cfgScale: 7,
      seed: Math.floor(Math.random() * 1000000),
    });

    const result = await tracedCall("creator-sheet-generation", async () => {
      return runComfyWorkflow(workflow);
    });

    if (result.images.length === 0) {
      throw new Error("No images returned from ComfyUI");
    }

    // Download and save the reference sheet
    const imageResponse = await fetch(result.images[0].url);
    const imageBuffer = Buffer.from(await imageResponse.arrayBuffer());
    const filename = `${nanoid()}.png`;
    const referenceSheetUrl = await saveImage(
      imageBuffer,
      workspaceId,
      "creators",
      filename,
    );

    // Save the creator in the database
    const [creator] = await db
      .insert(aiCreators)
      .values({
        workspaceId,
        name: spec.name,
        description: spec.description,
        referenceSheetUrl,
        styleProfile: {
          gender: spec.gender,
          ageRange: spec.ageRange,
          ethnicity: spec.ethnicity,
          outfit: spec.outfit,
          setting: spec.setting,
          style: spec.style,
        },
        isBuiltin: false,
      })
      .returning();

    return creator.id;
  } catch (err) {
    await refundCredits(userId, workspaceId, "creator_sheet");
    throw err;
  }
}

/**
 * List all creators in a workspace.
 */
export async function listCreators(workspaceId: string) {
  return db
    .select()
    .from(aiCreators)
    .where(eq(aiCreators.workspaceId, workspaceId));
}

/**
 * Get a creator by ID.
 */
export async function getCreator(creatorId: string) {
  const [creator] = await db
    .select()
    .from(aiCreators)
    .where(eq(aiCreators.id, creatorId))
    .limit(1);
  return creator;
}
