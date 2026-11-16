/**
 * Brand Learning (Feature 1) — Core extraction logic.
 * Takes crawled site data + processed images and uses Claude to produce
 * a structured brand profile.
 */

import { callClaudeJSON } from "@/lib/ai/claude";
import { db } from "@/lib/db";
import { brandProfiles } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import type { CrawlResult } from "@/lib/crawlers/crawl4ai";
import type {
  ProductEntry,
  PaletteColor,
  AudienceProfile,
} from "@/lib/db/schema";

const EXTRACTION_PROMPT = `You are a brand analyst. Analyze the following website crawl data and extract a comprehensive brand profile.

Website Content:
{content}

Brand Colors (hex): {colors}

Product Images (descriptions): {images}

Extract and return as JSON:
{{
  "name": "Brand name",
  "products": [
    {{
      "name": "Product name",
      "description": "1-2 sentence description",
      "price": "Price if mentioned",
      "features": ["feature1", "feature2"]
    }}
  ],
  "valueProps": ["Core value proposition 1", "Value prop 2", ...],
  "toneWords": ["casual", "professional", "playful", ...],
  "palette": [
    {{
      "hex": "#RRGGBB",
      "name": "Color name",
      "usage": "Where this color appears (buttons, headers, backgrounds)"
    }}
  ],
  "audience": [
    {{
      "name": "Primary audience label",
      "demographics": "Age, gender, location, income if identifiable",
      "interests": ["interest1", "interest2", ...]
    }}
  ]
}}

Guidelines:
- Extract 3-7 products
- 3-5 value propositions (what the brand says makes them different)
- 5-8 tone words (single adjectives)
- 4-6 palette colors with descriptive names
- 1-3 audience profiles
- Base everything on the actual crawled content, not assumptions`;

export async function extractBrandProfile(
  crawlResults: CrawlResult[],
  colors: string[],
  imageDescriptions: string[],
): Promise<{
  name: string;
  products: ProductEntry[];
  valueProps: string[];
  toneWords: string[];
  palette: PaletteColor[];
  audience: AudienceProfile[];
}> {
  const content = crawlResults
    .map(
      (r) =>
        `--- ${r.url} ---\nTitle: ${r.title}\n${r.textContent.slice(0, 3000)}`,
    )
    .join("\n\n");

  const prompt = EXTRACTION_PROMPT.replace("{content}", content)
    .replace("{colors}", colors.join(", "))
    .replace("{images}", imageDescriptions.join("\n"));

  return callClaudeJSON(prompt, {
    traceName: "brand-learning-extraction",
    model: "sonnet",
    temperature: 0.3,
    metadata: { pageCount: crawlResults.length, colorCount: colors.length },
  });
}

/**
 * Update a brand profile in the database.
 */
export async function updateBrandProfile(
  profileId: string,
  data: Partial<typeof brandProfiles.$inferInsert>,
): Promise<void> {
  await db
    .update(brandProfiles)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(brandProfiles.id, profileId));
}

/**
 * Get a brand profile by ID, including all related data.
 */
export async function getBrandProfile(profileId: string) {
  const [profile] = await db
    .select()
    .from(brandProfiles)
    .where(eq(brandProfiles.id, profileId))
    .limit(1);
  return profile;
}

/**
 * Get all brand profiles for a workspace.
 */
export async function getWorkspaceBrandProfiles(workspaceId: string) {
  return db
    .select()
    .from(brandProfiles)
    .where(eq(brandProfiles.workspaceId, workspaceId));
}
