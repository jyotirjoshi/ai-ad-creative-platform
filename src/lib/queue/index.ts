/**
 * Queue — Upstash QStash for Vercel serverless.
 * QStash publishes jobs as HTTP POST requests to Vercel API routes.
 * Each /api/workers/* route acts as its own worker endpoint.
 */

import { Client as QStashClient } from "@upstash/qstash";

let _qstash: QStashClient | null = null;

function getQStash(): QStashClient {
  if (_qstash) return _qstash;
  _qstash = new QStashClient({ token: process.env.QSTASH_TOKEN! });
  return _qstash;
}

export const WORKER_ROUTES = {
  brandLearn: "/api/workers/brand-learn",
  adRadar: "/api/workers/ad-radar",
  audienceResearch: "/api/workers/audience-research",
  generateAd: "/api/workers/generate-ad",
  remixAd: "/api/workers/remix-ad",
  generateCreator: "/api/workers/generate-creator",
  ugcVideo: "/api/workers/ugc-video",
  aiVideo: "/api/workers/ai-video",
  metaLaunch: "/api/workers/meta-launch",
  pullResults: "/api/workers/pull-results",
  schedulePost: "/api/workers/schedule-post",
} as const;

export type WorkerName = keyof typeof WORKER_ROUTES;
export type QueueName = WorkerName;
export const QUEUE_NAMES = WORKER_ROUTES;

function appUrl(): string {
  if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

/**
 * Enqueue a job via QStash — publishes to the worker API route.
 */
export async function enqueueJob(
  worker: WorkerName,
  payload: Record<string, unknown>,
  opts?: { delaySeconds?: number; retries?: number },
): Promise<string> {
  const qstash = getQStash();
  const url = `${appUrl()}${WORKER_ROUTES[worker]}`;

  const res = await qstash.publishJSON({
    url,
    body: payload,
    retries: opts?.retries ?? 3,
    delay: opts?.delaySeconds,
  });

  return res.messageId;
}

/**
 * Verify a QStash request signature (called in every worker route).
 */
export async function verifyQStashSignature(req: Request): Promise<boolean> {
  const { Receiver } = await import("@upstash/qstash");
  const receiver = new Receiver({
    currentSigningKey: process.env.QSTASH_CURRENT_SIGNING_KEY!,
    nextSigningKey: process.env.QSTASH_NEXT_SIGNING_KEY!,
  });

  const signature = req.headers.get("upstash-signature") || "";
  const body = await req.text();

  try {
    await receiver.verify({ signature, body });
    return true;
  } catch {
    return false;
  }
}

/**
 * Unified queue interface — returns an object with an `add` method.
 * Uses QStash on Vercel. For local dev without QStash, calls the
 * worker route directly via fetch.
 */
export function getQueue(name: WorkerName) {
  return {
    add: async (_jobName: string, data: Record<string, unknown>) => {
      // If QStash is configured, use it
      if (process.env.QSTASH_TOKEN) {
        const id = await enqueueJob(name, data);
        return { messageId: id };
      }
      // Local dev fallback: call the worker route directly
      const url = `${appUrl()}${WORKER_ROUTES[name]}`;
      await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      return { messageId: "local" };
    },
  };
}
