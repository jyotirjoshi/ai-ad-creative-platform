import type { Generation } from "./pipeline";
import { videoObjectUrl } from "@/lib/image/storage";
export async function videoView(job: Generation) {
  return {
    id: job.id,
    product: job.product,
    avatarName: job.avatar.name,
    script: job.script,
    videoType: job.videoType,
    status: job.status,
    error: job.error,
    campaignId: job.campaignId,
    estimatedCostUsd: job.estimatedCostUsd,
    createdAt: job.createdAt,
    completedAt: job.completedAt,
    // Sign fresh URLs for private storage on each authorized status read.
    videoUrl:
      job.status === "completed" && job.storageKey
        ? await videoObjectUrl(job.storageKey)
        : null,
    thumbnailUrl:
      job.status === "completed" && job.thumbnailKey
        ? await videoObjectUrl(job.thumbnailKey)
        : null,
  };
}
