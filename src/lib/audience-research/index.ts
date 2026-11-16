/**
 * Audience Research (Feature 3) — LLM clusters reviews into personas
 * with pains, desires, and language. Also lists gaps.
 */

import { db } from "@/lib/db";
import { audienceResearch, personas, audienceGaps } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { callClaudeJSON } from "@/lib/ai/claude";
import { collectAudienceData } from "@/lib/reddit/client";
import { chargeCredits, refundCredits } from "@/lib/billing/credits";
import type { RedditPost, RedditComment } from "@/lib/reddit/client";

const CLUSTERING_PROMPT = `You are a consumer research analyst. Analyze the following reviews and discussions about a brand and its competitors.

Brand: {brand}
Competitors: {competitors}

Reviews and Discussions:
{content}

Cluster the audience into 3-5 personas and identify gaps competitors aren't using.

Return as JSON:
{{
  "personas": [
    {{
      "name": "Persona name (e.g., 'The Budget Conscious Mom')",
      "description": "2-3 sentence description",
      "pains": ["pain point 1", "pain point 2", ...],
      "desires": ["desire 1", "desire 2", ...],
      "language": ["exact phrases they use", "words they use", ...],
      "demographics": {{
        "ageRange": "25-34",
        "gender": "mixed",
        "income": "middle"
      }}
    }}
  ],
  "gaps": [
    {{
      "angle": "The angle competitors aren't using",
      "description": "Why this is a gap and how to exploit it",
      "competitorsUsing": ["competitor that uses it, if any"],
      "opportunity": "Specific recommendation"
    }}
  ]
}}

Guidelines:
- Extract language from actual quotes where possible
- Personas should be distinct and actionable
- Gaps should be specific angles, not generic advice
- Focus on what customers actually say, not assumptions`;

export async function startAudienceResearch(
  workspaceId: string,
  brandProfileId: string,
  userId: string,
  brandName: string,
  competitors: string[],
): Promise<string> {
  const [research] = await db
    .insert(audienceResearch)
    .values({
      workspaceId,
      brandProfileId,
      status: "collecting",
    })
    .returning();

  await chargeCredits(userId, workspaceId, "audience_research", research.id);
  return research.id;
}

export async function processAudienceResearch(
  researchId: string,
  userId: string,
  workspaceId: string,
  brandName: string,
  competitors: string[],
): Promise<void> {
  try {
    // Step 1: Collect data from Reddit
    await db
      .update(audienceResearch)
      .set({ status: "collecting" })
      .where(eq(audienceResearch.id, researchId));

    const { posts, comments } = await collectAudienceData(brandName, competitors);

    // Store sources
    const sources = [
      ...posts.map((p) => ({
        source: "reddit_post",
        url: p.permalink,
        snippet: `${p.title}: ${p.selftext.slice(0, 500)}`,
        retrievedAt: new Date().toISOString(),
      })),
      ...comments.map((c) => ({
        source: "reddit_comment",
        url: c.permalink,
        snippet: c.body.slice(0, 500),
        retrievedAt: new Date().toISOString(),
      })),
    ];

    await db
      .update(audienceResearch)
      .set({ sources, status: "clustering" })
      .where(eq(audienceResearch.id, researchId));

    // Step 2: Claude clustering
    const content = formatContent(posts, comments);
    const prompt = CLUSTERING_PROMPT
      .replace("{brand}", brandName)
      .replace("{competitors}", competitors.join(", "))
      .replace("{content}", content);

    const result = await callClaudeJSON<{
      personas: Array<{
        name: string;
        description: string;
        pains: string[];
        desires: string[];
        language: string[];
        demographics: Record<string, string>;
      }>;
      gaps: Array<{
        angle: string;
        description: string;
        competitorsUsing: string[];
        opportunity: string;
      }>;
    }>(prompt, {
      traceName: "audience-research-clustering",
      model: "sonnet",
      temperature: 0.4,
      metadata: {
        postCount: posts.length,
        commentCount: comments.length,
        brand: brandName,
      },
    });

    // Step 3: Store personas
    for (const persona of result.personas) {
      await db.insert(personas).values({
        researchId,
        name: persona.name,
        description: persona.description,
        pains: persona.pains,
        desires: persona.desires,
        language: persona.language,
        demographics: persona.demographics,
      });
    }

    // Step 4: Store gaps
    for (const gap of result.gaps) {
      await db.insert(audienceGaps).values({
        researchId,
        angle: gap.angle,
        description: gap.description,
        competitorsUsing: gap.competitorsUsing,
        opportunity: gap.opportunity,
      });
    }

    await db
      .update(audienceResearch)
      .set({ status: "complete" })
      .where(eq(audienceResearch.id, researchId));
  } catch (err) {
    await refundCredits(userId, workspaceId, "audience_research", researchId);
    await db
      .update(audienceResearch)
      .set({ status: "failed" })
      .where(eq(audienceResearch.id, researchId));
    throw err;
  }
}

function formatContent(
  posts: RedditPost[],
  comments: RedditComment[],
): string {
  const postText = posts
    .slice(0, 30)
    .map((p) => `[r/${p.subreddit}] ${p.title}\n${p.selftext.slice(0, 1000)}`)
    .join("\n---\n");

  const commentText = comments
    .slice(0, 50)
    .map((c) => `"${c.body.slice(0, 500)}" (score: ${c.score})`)
    .join("\n---\n");

  return `POSTS:\n${postText}\n\nCOMMENTS:\n${commentText}`;
}
