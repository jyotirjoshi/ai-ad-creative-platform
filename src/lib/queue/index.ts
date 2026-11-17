/**
 * Queue — Upstash QStash for Vercel serverless.
 *
 * Instead of BullMQ (which needs a persistent Redis connection),
 * QStash publishes jobs as HTTP POST requests to Vercel API routes.
 * Each route acts as its own worker endpoint.
 *
 * Local dev: BullMQ + Redis still works (set QUEUE_PROVIDER=bullmq).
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
  metaLaunch: "/api/workers/meta-launch",
  pullResults: "/api/workers/pull-results",
  schedulePost: "/api/workers/schedule-post",
} as const;

export type WorkerName = keyof typeof WORKER_ROUTES;

const appUrl = () =>
  process.env.NEXT_PUBLIC_APP_URL ||
  process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : "http://localhost:3000";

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
export async function verifyQStashSignature(
  req: Request,
): Promise<boolean> {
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

// ─── Local dev fallback with BullMQ ──────────────────────
// When QUEUE_PROVIDER=bullmq (local dev with Docker Redis),
// fall back to the original BullMQ implementation.

import { Queue } from "bullmq";
import IORedis from "ioredis";

let _redis: IORedis | null = null;

export function getRedis(): IORedis {
  if (_redis) return _redis;
  _redis = new IORedis({
    host: process.env.REDIS_HOST || "localhost",
    port: parseInt(process.env.REDIS_PORT || "6379"),
    password: process.env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: null,
  });
  return _redis;
}

const _queues: Partial<Record<WorkerName, Queue>> = {};

function getBullQueue(name: WorkerName): Queue {
  if (_queues[name]) return _queues[name]!;
  const q = new Queue(name, {
    connection: getRedis(),
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: "exponential", delay: 5000 },
      removeOnComplete: { count: 100 },
      removeOnFail: { count: 500 },
    },
  });
  _queues[name] = q;
  return q;
}

/**
 * Unified enqueue — uses QStash on Vercel, BullMQ locally.
 * Synchronous — returns the queue object directly.
 */
export function getQueue(name: WorkerName) {
  if (process.env.QUEUE_PROVIDER === "bullmq") {
    return {
      add: async (_jobName: string, data: Record<string, unknown>) => {
        await getBullQueue(name).add(_jobName, data);
        return { messageId: "local" };
      },
    };
  }
  return {
    add: async (_jobName: string, data: Record<string, unknown>) => {
      const id = await enqueueJob(name, data);
      return { messageId: id };
    },
  };
}

// Legacy re-exports so existing code doesn't break
export const QUEUE_NAMES = WORKER_ROUTES;
export type QueueName = WorkerName;
