/**
 * Campaign Planner (Feature 4) — Agent tools.
 * Each pipeline step is a tool the agent can call via the Vercel AI SDK.
 * Langfuse traces every call and its cost.
 */

import { tool } from "ai";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  brandProfiles,
  audienceResearch,
  personas,
  audienceGaps,
  adRadarItems,
  learnings,
  campaigns,
  campaignConcepts,
  formatTemplates,
} from "@/lib/db/schema";
import { eq, desc, and } from "drizzle-orm";
import { callClaudeJSON } from "@/lib/ai/claude";

/**
 * Tool: Read the brand profile for this workspace.
 */
export const readBrandProfileTool = tool({
  description: "Read the full brand profile including products, value props, tone, palette, and audience",
  inputSchema: z.object({
    brandProfileId: z.string().uuid(),
  }),
  execute: async ({ brandProfileId }) => {
    const [profile] = await db
      .select()
      .from(brandProfiles)
      .where(eq(brandProfiles.id, brandProfileId))
      .limit(1);
    if (!profile) return { error: "Brand profile not found" };
    return {
      name: profile.name,
      products: profile.products,
      valueProps: profile.valueProps,
      toneWords: profile.toneWords,
      palette: profile.palette,
      audience: profile.audience,
      productImages: profile.productImages,
    };
  },
});

/**
 * Tool: Read personas and gaps from audience research.
 */
export const readPersonasTool = tool({
  description: "Read all personas (pains, desires, language) and audience gaps from research",
  inputSchema: z.object({
    researchId: z.string().uuid(),
  }),
  execute: async ({ researchId }) => {
    const personaList = await db
      .select()
      .from(personas)
      .where(eq(personas.researchId, researchId));

    const gaps = await db
      .select()
      .from(audienceGaps)
      .where(eq(audienceGaps.researchId, researchId));

    return {
      personas: personaList.map((p) => ({
        name: p.name,
        description: p.description,
        pains: p.pains,
        desires: p.desires,
        language: p.language,
      })),
      gaps: gaps.map((g) => ({
        angle: g.angle,
        description: g.description,
        opportunity: g.opportunity,
      })),
    };
  },
});

/**
 * Tool: Read Radar winners (long-running competitor ads).
 */
export const readRadarWinnersTool = tool({
  description: "Read competitor ads flagged as likely winners (long-running) from Ad Radar",
  inputSchema: z.object({
    workspaceId: z.string().uuid(),
    limit: z.number().default(20),
  }),
  execute: async ({ workspaceId, limit }) => {
    const winners = await db
      .select({
        id: adRadarItems.id,
        brandName: adRadarItems.brandName,
        hook: adRadarItems.hook,
        bodyText: adRadarItems.bodyText,
        imageUrl: adRadarItems.imageUrl,
        adFormat: adRadarItems.adFormat,
        daysRunning: adRadarItems.daysRunning,
      })
      .from(adRadarItems)
      .where(
        and(
          eq(adRadarItems.workspaceId, workspaceId),
          eq(adRadarItems.isLikelyWinner, true),
        ),
      )
      .orderBy(desc(adRadarItems.daysRunning))
      .limit(limit);

    return { winners };
  },
});

/**
 * Tool: Read past learnings (rejections + results).
 */
export const readLearningsTool = tool({
  description: "Read the most relevant past learnings from rejected assets and performance results",
  inputSchema: z.object({
    workspaceId: z.string().uuid(),
    limit: z.number().default(10),
  }),
  execute: async ({ workspaceId, limit }) => {
    const recentLearnings = await db
      .select({
        text: learnings.text,
        category: learnings.category,
        source: learnings.source,
        weight: learnings.weight,
      })
      .from(learnings)
      .where(eq(learnings.workspaceId, workspaceId))
      .orderBy(desc(learnings.createdAt))
      .limit(limit);

    return { learnings: recentLearnings };
  },
});

/**
 * Tool: List available format templates.
 */
export const listFormatsTool = tool({
  description: "List all available ad format templates (meme, tweet, billboard, etc.)",
  inputSchema: z.object({
    workspaceId: z.string().uuid().optional(),
  }),
  execute: async ({ workspaceId }) => {
    const conditions = [];
    if (workspaceId) {
      // Get both built-in and workspace-specific
      const templates = await db
        .select()
        .from(formatTemplates)
        .orderBy(desc(formatTemplates.isBuiltin));
      return { formats: templates };
    }
    const templates = await db
      .select()
      .from(formatTemplates)
      .where(eq(formatTemplates.isBuiltin, true));
    return { formats: templates };
  },
});

/**
 * Tool: Propose a campaign plan. The agent calls this with its proposed plan.
 * The user then approves or edits before generation begins.
 */
export const proposeCampaignTool = tool({
  description: "Propose a complete campaign plan with audiences, angles, hooks, and format mix. User must approve before generation.",
  inputSchema: z.object({
    campaignName: z.string(),
    audiences: z.array(z.string()).describe("Target audience labels"),
    angles: z.array(z.string()).describe("Key messaging angles"),
    hooks: z.array(z.string()).describe("Opening hooks/attention grabbers"),
    formats: z.array(z.string()).describe("Format keys to use"),
    concepts: z.array(
      z.object({
        persona: z.string(),
        angle: z.string(),
        hook: z.string(),
        format: z.string(),
        rationale: z.string(),
      }),
    ),
  }),
  execute: async (params) => {
    // Return the plan for user approval — it's not saved yet
    return {
      status: "proposed",
      plan: params,
      message: "Review and approve this plan before generation starts.",
    };
  },
});

/**
 * Tool: Save an approved campaign plan to the database.
 */
export const saveCampaignTool = tool({
  description: "Save an approved campaign with its concepts to the database",
  inputSchema: z.object({
    workspaceId: z.string().uuid(),
    brandProfileId: z.string().uuid().optional(),
    researchId: z.string().uuid().optional(),
    name: z.string(),
    plan: z.object({
      audiences: z.array(z.string()),
      angles: z.array(z.string()),
      hooks: z.array(z.string()),
      formats: z.array(z.string()),
      concepts: z.array(
        z.object({
          persona: z.string(),
          angle: z.string(),
          hook: z.string(),
          format: z.string(),
          rationale: z.string(),
        }),
      ),
    }),
  }),
  execute: async (params) => {
    const [campaign] = await db
      .insert(campaigns)
      .values({
        workspaceId: params.workspaceId,
        brandProfileId: params.brandProfileId,
        researchId: params.researchId,
        name: params.name,
        status: "approved",
        plan: params.plan,
        approvedAt: new Date(),
      })
      .returning();

    for (const concept of params.plan.concepts) {
      await db.insert(campaignConcepts).values({
        campaignId: campaign.id,
        angle: concept.angle,
        hook: concept.hook,
        formatKey: concept.format,
        headline: "",
        bodyCopy: "",
        status: "pending",
      });
    }

    return { campaignId: campaign.id, conceptCount: params.plan.concepts.length };
  },
});

export const campaignPlannerTools = {
  readBrandProfile: readBrandProfileTool,
  readPersonas: readPersonasTool,
  readRadarWinners: readRadarWinnersTool,
  readLearnings: readLearningsTool,
  listFormats: listFormatsTool,
  proposeCampaign: proposeCampaignTool,
  saveCampaign: saveCampaignTool,
} as const;
