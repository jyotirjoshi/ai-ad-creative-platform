import { randomUUID } from "node:crypto";
import { and, eq, inArray, isNull, lt, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { videoGenerations } from "@/lib/db/schema";
import { enqueueJob } from "@/lib/queue";
import { activeStatuses } from "./contracts";
import {
  presenterStatus,
  ProviderError,
  renderStatus,
  startPresenter,
  startRender,
} from "./providers";
import { persistRender } from "./storage";

export type Generation = typeof videoGenerations.$inferSelect;
export const LEASE_MS = 240_000;
export const MAX_ATTEMPTS = 8;
export function uncertainSubmission(status: string) {
  return status === "submitting_presenter" || status === "submitting_render";
}
export function failureDisposition(
  status: string,
  attempts: number,
  error: unknown,
) {
  if (uncertainSubmission(status)) {
    // Only explicit rejection proves the provider did not accept the request. Timeouts/5xx/invalid responses are ambiguous.
    if (
      error instanceof ProviderError &&
      [400, 401, 402, 403, 404, 422].includes(error.status)
    )
      return "failed" as const;
    return "needs_review" as const;
  }
  return attempts >= MAX_ATTEMPTS ? ("failed" as const) : ("retry" as const);
}
export async function dispatch(id: string, delaySeconds = 0) {
  return enqueueJob("aiVideo", { id }, { delaySeconds, retries: 3 });
}
const productionDependencies = {
  db,
  startPresenter,
  presenterStatus,
  startRender,
  renderStatus,
  persistRender,
  dispatch,
};
export async function advance(
  id: string,
  dependencies = productionDependencies,
) {
  const {
    db,
    startPresenter,
    presenterStatus,
    startRender,
    renderStatus,
    persistRender,
    dispatch,
  } = dependencies;
  const token = randomUUID();
  const now = new Date();
  const [job] = await db
    .update(videoGenerations)
    .set({ leaseToken: token, leaseUntil: new Date(Date.now() + LEASE_MS) })
    .where(
      and(
        eq(videoGenerations.id, id),
        inArray(videoGenerations.status, [...activeStatuses]),
        or(
          isNull(videoGenerations.leaseUntil),
          lt(videoGenerations.leaseUntil, now),
        ),
      ),
    )
    .returning();
  if (!job) return;
  const update = async (values: Partial<Generation>) => {
    const [updated] = await db
      .update(videoGenerations)
      .set({ ...values, updatedAt: new Date() })
      .where(
        and(
          eq(videoGenerations.id, id),
          eq(videoGenerations.leaseToken, token),
        ),
      )
      .returning();
    if (!updated) throw new Error("Generation lease lost");
    Object.assign(job, updated);
  };
  try {
    if (uncertainSubmission(job.status)) {
      await update({
        status: "needs_review",
        error:
          "Submission was interrupted. An operator must check the provider dashboard before retrying to avoid a duplicate charge.",
      });
    } else if (Date.now() - job.createdAt.getTime() > 24 * 60 * 60 * 1000) {
      await update({
        status: "failed",
        error:
          "Generation exceeded 24 hours. Check the provider dashboard before starting another video.",
      });
    } else if (job.status === "queued") {
      await update({ status: "submitting_presenter", error: null });
      const providerJobId = await startPresenter(
        job.id,
        job.avatar,
        job.script,
      );
      await update({ providerJobId, status: "presenter", attempts: 0 });
    } else if (job.status === "presenter") {
      if (!job.providerJobId) throw new Error("Missing presenter ID");
      const result = await presenterStatus(job.providerJobId);
      if (result.status === "failed") {
        await update({
          status: "failed",
          error:
            "Presenter generation failed. Check your HeyGen account for details.",
        });
      } else if (result.status === "completed") {
        if (
          !result.video_url ||
          !result.duration ||
          result.duration <= 0 ||
          result.duration > 120
        )
          throw new Error("Invalid presenter output");
        await update({
          presenterUrl: result.video_url,
          durationSeconds: String(result.duration),
          status: "submitting_render",
          error: null,
        });
        const renderJobId = await startRender(
          id,
          job.product,
          result.video_url,
          result.duration,
          Boolean(job.affiliateUrl),
        );
        await update({ renderJobId, status: "rendering", attempts: 0 });
      }
    } else if (job.status === "rendering" || job.status === "storing") {
      if (!job.renderJobId) throw new Error("Missing render ID");
      const result = await renderStatus(job.renderJobId);
      if (result.status === "failed") {
        await update({
          status: "failed",
          error:
            "Video composition failed. Check your Creatomate API log for details.",
        });
      } else if (result.status === "succeeded") {
        if (
          !result.url ||
          result.output_format !== "mp4" ||
          !result.width ||
          !result.height ||
          Math.abs(result.width / result.height - 9 / 16) > 0.001
        )
          throw new Error("Render must be a vertical 9:16 MP4");
        await update({ status: "storing" });
        const stored = await persistRender(
          job.workspaceId,
          id,
          result.url,
          result.snapshot_url,
        );
        await update({
          ...stored,
          status: "completed",
          videoUrl: `/api/ai-video/media/${id}`,
          thumbnailUrl: stored.thumbnailKey
            ? `/api/ai-video/media/${id}?thumbnail=1`
            : null,
          completedAt: new Date(),
          error: null,
          attempts: 0,
        });
      }
    }
  } catch (error) {
    const attempts = job.attempts + 1;
    const disposition = failureDisposition(job.status, attempts, error);
    await update({
      attempts,
      ...(disposition === "retry" ? {} : { status: disposition }),
      error:
        disposition === "needs_review"
          ? "Provider submission could not be confirmed. Check the provider dashboard before retrying; a video may already have been billed."
          : disposition === "failed"
            ? "Generation could not finish. Review provider configuration and logs before starting another video."
            : "A service is temporarily unavailable. Retrying automatically.",
    });
  } finally {
    const delaySeconds = Math.min(300, 30 * 2 ** Math.min(job.attempts, 4));
    await db
      .update(videoGenerations)
      .set({
        leaseToken: null,
        leaseUntil: null,
        nextAttemptAt: new Date(Date.now() + delaySeconds * 1000),
      })
      .where(
        and(
          eq(videoGenerations.id, id),
          eq(videoGenerations.leaseToken, token),
        ),
      );
    if ((activeStatuses as readonly string[]).includes(job.status)) {
      // Recovery cron reads durable due rows if publish fails or a worker is terminated.
      await dispatch(id, delaySeconds).catch(() => {});
    }
  }
}
export async function recoverDueJobs() {
  const jobs = await db
    .select({ id: videoGenerations.id })
    .from(videoGenerations)
    .where(
      and(
        inArray(videoGenerations.status, [...activeStatuses]),
        lt(videoGenerations.nextAttemptAt, new Date()),
        or(
          isNull(videoGenerations.leaseUntil),
          lt(videoGenerations.leaseUntil, new Date()),
        ),
      ),
    )
    .orderBy(videoGenerations.nextAttemptAt)
    .limit(100);
  const results = await Promise.allSettled(jobs.map((job) => dispatch(job.id)));
  return {
    dispatched: results.filter((r) => r.status === "fulfilled").length,
    failed: results.filter((r) => r.status === "rejected").length,
  };
}
