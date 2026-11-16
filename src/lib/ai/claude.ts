import Anthropic from "@anthropic-ai/sdk";
import { tracedCall } from "@/lib/tracing/langfuse";

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

export const CLAUDE_MODELS = {
  sonnet: "claude-sonnet-4-20250514",
  opus: "claude-opus-4-20250514",
  haiku: "claude-haiku-4-20250422",
} as const;

export type ClaudeModel = keyof typeof CLAUDE_MODELS;

interface ClaudeOptions {
  model?: ClaudeModel;
  systemPrompt?: string;
  maxTokens?: number;
  temperature?: number;
  traceName?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Call Claude with Langfuse tracing. Returns the text response.
 */
export async function callClaude(
  prompt: string,
  opts: ClaudeOptions = {},
): Promise<string> {
  const model = CLAUDE_MODELS[opts.model || "sonnet"];

  return tracedCall(
    opts.traceName || "claude-call",
    async () => {
      const response = await anthropic.messages.create({
        model,
        max_tokens: opts.maxTokens || 4096,
        temperature: opts.temperature ?? 0.7,
        system: opts.systemPrompt,
        messages: [{ role: "user", content: prompt }],
      });

      const text = response.content
        .filter((b) => b.type === "text")
        .map((b) => ("text" in b ? b.text : ""))
        .join("");

      return text;
    },
    {
      input: prompt,
      model,
      metadata: opts.metadata,
    },
  );
}

/**
 * Call Claude and parse JSON from the response.
 */
export async function callClaudeJSON<T>(
  prompt: string,
  opts: ClaudeOptions = {},
): Promise<T> {
  const raw = await callClaude(prompt, {
    ...opts,
    systemPrompt:
      opts.systemPrompt ||
      "You are a helpful assistant. Always respond with valid JSON only, no markdown code blocks.",
  });

  // Strip markdown code blocks if present
  const cleaned = raw.replace(/```json?\n?/g, "").replace(/```$/g, "").trim();
  return JSON.parse(cleaned) as T;
}

export { anthropic };
