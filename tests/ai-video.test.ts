import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { eq } from "drizzle-orm";
import { db as productionDb } from "../src/lib/db";
import { videoGenerations } from "../src/lib/db/schema";
import {
  callbackSignature,
  verifyCallback,
  productKey,
  providerMediaUrl,
  claimWarning,
} from "../src/lib/ai-video/security";
import { generateSchema, avatarSchema } from "../src/lib/ai-video/contracts";
import { advance, failureDisposition } from "../src/lib/ai-video/pipeline";
import {
  ProviderError,
  presenterPayload,
  renderPayload,
  startRender,
  startPresenter,
} from "../src/lib/ai-video/providers";

const pg = new PGlite();
const database = drizzle(pg) as unknown as typeof productionDb;
const secret = "test-secret-with-at-least-thirty-two-characters";
const product = {
  id: "product-1",
  brandProfileId: randomUUID(),
  brandName: "Test brand",
  name: "Daily bag",
  description: "A compact bag",
  imageUrl: "https://assets.example.com/bag.jpg",
  features: ["Two pockets"],
  brandColor: "#6366f1",
};
const avatar = {
  id: "creator-1",
  name: "Alex",
  description: "Warm and clear",
  imageUrl: "https://assets.example.com/alex.jpg",
  voiceId: "licensed-voice",
  rightsConfirmed: true as const,
};
const script =
  "Meet the Daily bag, a compact bag with two pockets. Explore the product details today.";
before(async () => {
  process.env.AI_VIDEO_WEBHOOK_SECRET = secret;
  process.env.NEXT_PUBLIC_APP_URL = "https://inbff.example.com";
  await pg.exec(
    "CREATE TABLE users (id uuid PRIMARY KEY); CREATE TABLE workspaces (id uuid PRIMARY KEY); CREATE TABLE campaigns (id uuid PRIMARY KEY); CREATE TABLE accounts (id uuid PRIMARY KEY);",
  );
  await pg.exec(
    await readFile(
      new URL("../drizzle/0001_ai_video_studio.sql", import.meta.url),
      "utf8",
    ),
  );
});
after(async () => {
  await pg.close();
});
async function createJob(
  extra: Partial<typeof videoGenerations.$inferInsert> = {},
) {
  const userId = randomUUID(),
    workspaceId = randomUUID();
  await pg.query("INSERT INTO users VALUES ($1)", [userId]);
  await pg.query("INSERT INTO workspaces VALUES ($1)", [workspaceId]);
  const [job] = await database
    .insert(videoGenerations)
    .values({
      userId,
      workspaceId,
      productId: product.id,
      product,
      avatarId: avatar.id,
      avatar,
      script,
      videoType: "product_showcase",
      requestId: randomUUID(),
      requestHash: "hash",
      approvedAt: new Date(),
      rightsConfirmedAt: new Date(),
      ...extra,
    })
    .returning();
  return job;
}
async function getJob(id: string) {
  return (
    await database
      .select()
      .from(videoGenerations)
      .where(eq(videoGenerations.id, id))
  )[0];
}
function dependencies() {
  const calls = { presenter: 0, render: 0, stored: 0, dispatch: 0 };
  return {
    calls,
    deps: {
      db: database,
      startPresenter: async () => {
        calls.presenter++;
        return "heygen-job";
      },
      presenterStatus: async () => ({
        status: "completed",
        video_url: "https://media.heygen.com/presenter.mp4",
        duration: 30,
      }),
      startRender: async () => {
        calls.render++;
        return "render-job";
      },
      renderStatus: async () => ({
        id: "render-job",
        status: "succeeded",
        url: "https://cdn.creatomate.com/render.mp4",
        snapshot_url: "https://cdn.creatomate.com/render.jpg",
        output_format: "mp4",
        width: 1080,
        height: 1920,
      }),
      persistRender: async () => {
        calls.stored++;
        return {
          storageKey: "private/video.mp4",
          thumbnailKey: "private/thumb.jpg",
        };
      },
      dispatch: async () => {
        calls.dispatch++;
        return "queue-message";
      },
    },
  };
}

test("callback signatures are bound to job, provider, expiration and secret", () => {
  const expires = String(Date.now() + 10000),
    signature = callbackSignature("job", "heygen", expires, secret);
  assert.equal(
    verifyCallback("job", "heygen", expires, signature, secret),
    true,
  );
  assert.equal(
    verifyCallback("other-job", "heygen", expires, signature, secret),
    false,
  );
  assert.equal(
    verifyCallback("job", "creatomate", expires, signature, secret),
    false,
  );
  assert.equal(
    verifyCallback("job", "heygen", expires, signature, "wrong"),
    false,
  );
  assert.equal(
    verifyCallback(
      "job",
      "heygen",
      expires,
      signature,
      secret,
      Number(expires) + 1,
    ),
    false,
  );
  assert.equal(
    verifyCallback("job", "heygen", expires, "malformed", secret),
    false,
  );
});
test("approval and rights cannot be bypassed with missing or false flags", () => {
  const body = {
    productId: "1",
    avatarId: "1",
    videoType: "product_showcase",
    script,
    requestId: randomUUID(),
    approved: true,
    rightsConfirmed: true,
    claimsConfirmed: true,
  };
  assert.equal(generateSchema.safeParse(body).success, true);
  for (const field of ["approved", "rightsConfirmed", "claimsConfirmed"])
    assert.equal(
      generateSchema.safeParse({ ...body, [field]: false }).success,
      false,
    );
  assert.equal(
    generateSchema.safeParse({ ...body, videoType: "testimonial" }).success,
    false,
  );
  assert.equal(
    avatarSchema.safeParse({ ...avatar, rightsConfirmed: false }).success,
    false,
  );
});
test("product identities follow contents instead of array positions", () => {
  const entry = { name: "Bag", description: "Canvas" };
  assert.equal(productKey("brand", entry), productKey("brand", { ...entry }));
  assert.notEqual(productKey("brand", entry), productKey("other", entry));
  assert.notEqual(
    productKey("brand", entry),
    productKey("brand", { ...entry, description: "Nylon" }),
  );
});
test("server downloads reject untrusted hosts, credentials and non-HTTPS schemes", () => {
  assert.equal(
    providerMediaUrl("https://cdn.creatomate.com/video.mp4"),
    "https://cdn.creatomate.com/video.mp4",
  );
  for (const url of [
    "http://cdn.creatomate.com/a",
    "https://creatomate.com.evil.test/a",
    "http://127.0.0.1/a",
    "https://user:pass@cdn.creatomate.com/a",
    "file:///etc/passwd",
  ])
    assert.throws(() => providerMediaUrl(url));
});
test("deceptive first-person testimonials are flagged", () => {
  assert.ok(claimWarning("I tried it and my results were guaranteed."));
  assert.equal(claimWarning(script), null);
});
test("Avatar IV and composition payloads include the approved script, captions and disclosure", () => {
  const p = presenterPayload("id", avatar, script);
  assert.equal(p.type, "image");
  assert.equal(p.script, script);
  assert.equal(p.aspect_ratio, "9:16");
  const r = renderPayload(
    "id",
    product,
    "https://media.heygen.com/video.mp4",
    30,
    true,
  );
  assert.equal(r.width / r.height, 9 / 16);
  assert.equal(r.output_format, "mp4");
  assert.ok(
    r.elements.some(
      (e) => "transcript_source" in e && e.transcript_source === "Presenter",
    ),
  );
  assert.ok(
    r.elements.some(
      (e) => "text" in e && e.text.includes("Affiliate promotion"),
    ),
  );
});
test("provider adapters use v3 HeyGen and v2 Creatomate, preserving returned job IDs", async () => {
  const original = globalThis.fetch;
  const requests: { url: string; body: Record<string, unknown> }[] = [];
  process.env.HEYGEN_API_KEY = "test";
  process.env.CREATOMATE_API_KEY = "test";
  globalThis.fetch = async (url, init) => {
    requests.push({ url: String(url), body: JSON.parse(String(init?.body)) });
    return Response.json(
      String(url).includes("heygen")
        ? { data: { video_id: "h-123" } }
        : { id: "c-123", status: "planned" },
      { status: 202 },
    );
  };
  try {
    assert.equal(await startPresenter("job", avatar, script), "h-123");
    assert.equal(
      await startRender(
        "job",
        product,
        "https://media.heygen.com/video.mp4",
        30,
        false,
      ),
      "c-123",
    );
    assert.equal(requests[0].url, "https://api.heygen.com/v3/videos");
    assert.equal(requests[1].url, "https://api.creatomate.com/v2/renders");
  } finally {
    globalThis.fetch = original;
  }
});
test("full pipeline keeps final URL unset until successful rendering and durable storage", async () => {
  const job = await createJob();
  const { deps, calls } = dependencies();
  await advance(job.id, deps);
  assert.equal((await getJob(job.id)).status, "presenter");
  assert.equal((await getJob(job.id)).videoUrl, null);
  await advance(job.id, deps);
  assert.equal((await getJob(job.id)).status, "rendering");
  assert.equal((await getJob(job.id)).videoUrl, null);
  await advance(job.id, deps);
  const completed = await getJob(job.id);
  assert.equal(completed.status, "completed");
  assert.ok(completed.videoUrl);
  assert.equal(completed.storageKey, "private/video.mp4");
  assert.ok(completed.completedAt);
  await advance(job.id, deps);
  assert.deepEqual(
    { presenter: calls.presenter, render: calls.render, stored: calls.stored },
    { presenter: 1, render: 1, stored: 1 },
  );
});
test("concurrent and duplicate deliveries cannot submit a second presenter", async () => {
  const job = await createJob();
  const { deps, calls } = dependencies();
  deps.startPresenter = async () => {
    calls.presenter++;
    await new Promise((resolve) => setTimeout(resolve, 30));
    return "provider-id";
  };
  await Promise.all([advance(job.id, deps), advance(job.id, deps)]);
  assert.equal(calls.presenter, 1);
  assert.equal((await getJob(job.id)).status, "presenter");
});
test("ambiguous paid submissions stop for reconciliation instead of retrying", async () => {
  const job = await createJob();
  const { deps, calls } = dependencies();
  deps.startPresenter = async () => {
    calls.presenter++;
    throw new Error("connection lost after acceptance");
  };
  await advance(job.id, deps);
  await advance(job.id, deps);
  assert.equal((await getJob(job.id)).status, "needs_review");
  assert.equal(calls.presenter, 1);
});
test("expired submission leases do not cause re-submission after a worker crash", async () => {
  const job = await createJob({
    status: "submitting_render",
    leaseUntil: new Date(Date.now() - 1000),
  });
  const { deps, calls } = dependencies();
  await advance(job.id, deps);
  assert.equal((await getJob(job.id)).status, "needs_review");
  assert.equal(calls.render, 0);
});
test("private storage failures retry storage without another provider charge", async () => {
  const job = await createJob({
    status: "rendering",
    renderJobId: "render-job",
  });
  const { deps, calls } = dependencies();
  deps.persistRender = async () => {
    throw new Error("storage temporarily offline");
  };
  await advance(job.id, deps);
  const failedSave = await getJob(job.id);
  assert.equal(failedSave.status, "storing");
  assert.equal(failedSave.videoUrl, null);
  assert.equal(failedSave.attempts, 1);
  deps.persistRender = async () => ({
    storageKey: "video.mp4",
    thumbnailKey: "thumb.jpg",
  });
  await advance(job.id, deps);
  assert.equal((await getJob(job.id)).status, "completed");
  assert.equal(calls.presenter + calls.render, 0);
});
test("failed providers and exhausted read retries become terminal", async () => {
  const job = await createJob({
    status: "rendering",
    renderJobId: "render-job",
    attempts: 7,
  });
  const { deps } = dependencies();
  deps.renderStatus = async () => {
    throw new Error("network error");
  };
  await advance(job.id, deps);
  assert.equal((await getJob(job.id)).status, "failed");
  assert.equal(
    failureDisposition(
      "submitting_presenter",
      0,
      new ProviderError("HeyGen", 400),
    ),
    "failed",
  );
  assert.equal(
    failureDisposition(
      "submitting_presenter",
      0,
      new ProviderError("HeyGen", 500),
    ),
    "needs_review",
  );
});
test("unexpected render dimensions never publish a final MP4", async () => {
  const job = await createJob({
    status: "rendering",
    renderJobId: "render-job",
  });
  const { deps, calls } = dependencies();
  const render = deps.renderStatus;
  deps.renderStatus = async () => ({
    ...(await render()),
    width: 1920,
    height: 1080,
  });
  await advance(job.id, deps);
  assert.equal((await getJob(job.id)).videoUrl, null);
  assert.equal(calls.stored, 0);
});
test("database enforces idempotency and one active generation per user", async () => {
  const job = await createJob();
  const values = { ...job, id: randomUUID(), requestId: randomUUID() };
  await assert.rejects(() => database.insert(videoGenerations).values(values));
  await database
    .update(videoGenerations)
    .set({ status: "failed" })
    .where(eq(videoGenerations.id, job.id));
  await assert.rejects(() =>
    database
      .insert(videoGenerations)
      .values({ ...values, requestId: job.requestId }),
  );
});
test("recovery remains possible when queue publishing is unavailable", async () => {
  const job = await createJob();
  const { deps } = dependencies();
  deps.dispatch = async () => {
    throw new Error("queue unavailable");
  };
  await advance(job.id, deps);
  const saved = await getJob(job.id);
  assert.equal(saved.status, "presenter");
  assert.ok(saved.providerJobId);
  assert.equal(saved.leaseToken, null);
  assert.ok(saved.nextAttemptAt);
});

test("video access is scoped to both owner and workspace", async () => {
  const { findOwnedGeneration } = await import("../src/lib/ai-video/ownership");
  const job = await createJob();
  assert.equal(
    (await findOwnedGeneration(database, job.id, job.userId, job.workspaceId))
      ?.id,
    job.id,
  );
  assert.equal(
    await findOwnedGeneration(database, job.id, randomUUID(), job.workspaceId),
    undefined,
  );
  assert.equal(
    await findOwnedGeneration(database, job.id, job.userId, randomUUID()),
    undefined,
  );
});
