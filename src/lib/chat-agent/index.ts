/**
 * Chat with the Agent (Feature 16).
 * A side chat lets the user say things like "make 10 more like the winner".
 * The agent calls the same tools the UI uses via the Vercel AI SDK.
 * It must ask for confirmation before spending ad budget.
 */

import { anthropic } from "@ai-sdk/anthropic";
import { streamText, tool, stepCountIs } from "ai";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  generatedAssets,
  campaigns,
  brandProfiles,
  adResults,
  learnings,
  personas,
  audienceGaps,
  adRadarItems,
  formatTemplates,
  campaignConcepts,
} from "@/lib/db/schema";
import { eq, desc, and } from "drizzle-orm";
import { tracedCall } from "@/lib/tracing/langfuse";
import { getQueue } from "@/lib/queue";

const CHAT_SYSTEM_PROMPT = `You are an AI ad creative assistant. You help the user manage their ad creative pipeline through chat.

You can:
- Read brand profiles, personas, radar winners, and learnings to understand context
- Generate more ads like a winner ("make 10 more like the winner")
- Create and save new campaigns with concepts
- List available ad formats
- Launch ads on Meta (requires confirmation)
- Review performance results
- Schedule posts to social media

CRITICAL RULES:
- You MUST ask for confirmation before any action that spends credits or launches ads
- Never spend ad budget without explicit user approval
- Explain what you're about to do and the credit cost before doing it
- If the user asks for something ambiguous, clarify first
- Use the tools available to you — don't try to do things manually
- When generating ads, always reference the brand profile, personas, and past learnings`;

// ─── Chat Tools ─────────────────────────────────────────

// ─── Shared context tools (same as Campaign Planner) ────

const readBrandProfileTool = tool({
  description: "Read the full brand profile including products, value props, tone, palette, and audience",
  parameters: z.object({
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

const readPersonasTool = tool({
  description: "Read all personas (pains, desires, language) and audience gaps from research",
  parameters: z.object({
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

const readRadarWinnersTool = tool({
  description: "Read competitor ads flagged as likely winners (long-running) from Ad Radar",
  parameters: z.object({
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

const listFormatsTool = tool({
  description: "List all available ad format templates (meme, tweet, billboard, etc.)",
  parameters: z.object({}),
  execute: async () => {
    const templates = await db
      .select()
      .from(formatTemplates);
    return { formats: templates };
  },
});

const saveCampaignTool = tool({
  description: "Save a new campaign with concepts to the database",
  parameters: z.object({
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

// ─── Chat-specific action tools ─────────────────────────

const generateMoreAdsTool = tool({
  description: "Generate more ad variants similar to a winning asset. Charges credits. MUST get user confirmation first.",
  parameters: z.object({
    assetId: z.string().uuid().describe("The ID of the winning asset to replicate"),
    count: z.number().min(1).max(20).describe("How many variants to generate"),
    confirmed: z.boolean().describe("Must be true — user must confirm before generating"),
  }),
  execute: async ({ assetId, count, confirmed }) => {
    if (!confirmed) {
      return {
        error: "User confirmation required. Ask the user to confirm before generating ads.",
      };
    }

    const [asset] = await db
      .select()
      .from(generatedAssets)
      .where(eq(generatedAssets.id, assetId))
      .limit(1);

    if (!asset) return { error: "Asset not found" };
    if (!asset.campaignId) return { error: "Asset has no associated campaign" };

    // Queue generation jobs — pass real workspaceId from the asset
    for (let i = 0; i < count; i++) {
      await getQueue("generateAd").add("chat-generate", {
        conceptId: asset.conceptId,
        workspaceId: asset.workspaceId,
        userId: "chat-agent",
        brandProfileId: undefined,
        variantCount: 1,
      });
    }

    return {
      status: "queued",
      message: `Queued ${count} ad variants based on the winning asset.`,
      count,
    };
  },
});

const launchMetaAdsTool = tool({
  description: "Launch approved ads on Meta Ads. This spends ad budget. MUST get explicit user confirmation with the budget amount.",
  parameters: z.object({
    campaignId: z.string().uuid(),
    budgetDaily: z.number().positive().describe("Daily budget in dollars"),
    confirmed: z.boolean().describe("Must be true — user must confirm the budget before launching"),
  }),
  execute: async ({ campaignId, budgetDaily, confirmed }) => {
    if (!confirmed) {
      return {
        error: "User confirmation required. Ask the user to confirm the daily budget before launching.",
      };
    }

    const [campaign] = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, campaignId))
      .limit(1);

    if (!campaign) return { error: "Campaign not found" };

    await getQueue("metaLaunch").add("chat-launch", {
      campaignId,
      budgetDaily,
      workspaceId: campaign.workspaceId,
      userId: "chat-agent",
    });

    return {
      status: "queued",
      message: `Meta launch queued with $${budgetDaily}/day daily budget.`,
    };
  },
});

const getPerformanceSummaryTool = tool({
  description: "Get a summary of ad performance results, including winners and losers",
  parameters: z.object({
    workspaceId: z.string().uuid(),
  }),
  execute: async ({ workspaceId }) => {
    const results = await db
      .select({
        asset: generatedAssets,
        result: adResults,
      })
      .from(adResults)
      .innerJoin(generatedAssets, eq(adResults.assetId, generatedAssets.id))
      .where(eq(generatedAssets.workspaceId, workspaceId))
      .orderBy(desc(adResults.pulledAt))
      .limit(20);

    const winners = results.filter((r) => r.result.isWinner);
    const losers = results.filter((r) => r.result.isLoser);

    return {
      totalAdsTracked: results.length,
      winners: winners.map((r) => ({
        headline: r.asset.headline,
        roas: r.result.roas,
        format: r.asset.formatKey,
      })),
      losers: losers.map((r) => ({
        headline: r.asset.headline,
        roas: r.result.roas,
        format: r.asset.formatKey,
      })),
    };
  },
});

const getRecentLearningsTool = tool({
  description: "Get recent learnings from rejections and performance results",
  parameters: z.object({
    workspaceId: z.string().uuid(),
    limit: z.number().default(10),
  }),
  execute: async ({ workspaceId, limit }) => {
    const recentLearnings = await db
      .select({
        text: learnings.text,
        source: learnings.source,
        category: learnings.category,
      })
      .from(learnings)
      .where(eq(learnings.workspaceId, workspaceId))
      .orderBy(desc(learnings.createdAt))
      .limit(limit);

    return { learnings: recentLearnings };
  },
});

const chatTools = {
  readBrandProfile: readBrandProfileTool,
  readPersonas: readPersonasTool,
  readRadarWinners: readRadarWinnersTool,
  listFormats: listFormatsTool,
  saveCampaign: saveCampaignTool,
  generateMoreAds: generateMoreAdsTool,
  launchMetaAds: launchMetaAdsTool,
  getPerformanceSummary: getPerformanceSummaryTool,
  getRecentLearnings: getRecentLearningsTool,
};

// ─── Chat Stream ─────────────────────────────────────────

export async function runChatAgent(
  messages: Array<{ role: "user" | "assistant"; content: string }>,
  context: {
    workspaceId: string;
    userId: string;
  },
) {
  return tracedCall(
    "chat-agent",
    async () => {
      const result = streamText({
        model: anthropic("claude-sonnet-4-20250514"),
        system: `${CHAT_SYSTEM_PROMPT}\n\nWorkspace ID: ${context.workspaceId}`,
        messages,
        tools: chatTools,
        stopWhen: stepCountIs(10),
      });

      return result;
    },
    {
      input: { messageCount: messages.length },
      model: "claude-sonnet-4-20250514",
    },
  );
}

export { chatTools };
