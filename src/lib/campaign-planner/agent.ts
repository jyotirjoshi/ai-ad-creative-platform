/**
 * Campaign Planner (Feature 4) — Agent orchestration via Vercel AI SDK.
 * The agent reads brand profile, personas, Radar winners, and past learnings,
 * then proposes a campaign plan for user approval.
 */

import { anthropic } from "@ai-sdk/anthropic";
import { streamText, stepCountIs } from "ai";
import { campaignPlannerTools } from "./tools";
import { tracedCall } from "@/lib/tracing/langfuse";

const PLANNER_SYSTEM_PROMPT = `You are a senior ad creative strategist. Your job is to propose campaign plans for the user's brand.

Your process:
1. Read the brand profile to understand products, tone, and audience
2. Read personas and gaps from audience research
3. Read Radar winners to see what's working for competitors
4. Read past learnings to avoid repeating mistakes
5. List available formats
6. Propose a campaign plan with specific audiences, angles, hooks, and formats
7. Wait for user approval before saving

Rules:
- Propose 3-7 concepts per campaign
- Each concept should target a specific persona
- Use hooks that align with the persona's language
- Mix formats for variety (don't use all the same format)
- Reference past learnings to explain your choices
- Be specific and actionable, not generic
- If learnings show a hook type performs well, use more of it
- If learnings show a hook type fails, avoid it`;

export async function runCampaignPlanner(
  messages: Array<{ role: "user" | "assistant"; content: string }>,
  context: {
    workspaceId: string;
    brandProfileId?: string;
    researchId?: string;
    userId: string;
  },
) {
  return tracedCall(
    "campaign-planner-agent",
    async () => {
      const result = streamText({
        model: anthropic("claude-sonnet-4-20250514"),
        system: PLANNER_SYSTEM_PROMPT,
        messages,
        tools: campaignPlannerTools,
        stopWhen: stepCountIs(12),
        onError: ({ error }) => {
          console.error("Campaign planner error:", error);
        },
      });

      return result;
    },
    {
      input: { messageCount: messages.length, ...context },
      model: "claude-sonnet-4-20250514",
    },
  );
}

/**
 * Non-streaming version for simpler use cases.
 */
export async function runCampaignPlannerSync(
  userPrompt: string,
  context: {
    workspaceId: string;
    brandProfileId?: string;
    researchId?: string;
    userId: string;
  },
) {
  return tracedCall(
    "campaign-planner-agent-sync",
    async () => {
      const { generateText } = await import("ai");
      const result = await generateText({
        model: anthropic("claude-sonnet-4-20250514"),
        system: PLANNER_SYSTEM_PROMPT,
        messages: [{ role: "user", content: userPrompt }],
        tools: campaignPlannerTools,
        stopWhen: stepCountIs(12),
      });

      return result;
    },
    {
      input: userPrompt,
      model: "claude-sonnet-4-20250514",
      metadata: context,
    },
  );
}
