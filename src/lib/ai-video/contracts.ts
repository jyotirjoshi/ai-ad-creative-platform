import { z } from "zod";

export const videoTypes = [
  "product_recommendation",
  "product_showcase",
  "ugc_advertisement",
] as const;
export const videoTypeSchema = z.enum(videoTypes);
export type VideoType = z.infer<typeof videoTypeSchema>;
export const formats = [
  {
    id: "product_recommendation",
    name: "Product recommendation",
    description: "Introduce a product and explain who it’s for.",
  },
  {
    id: "product_showcase",
    name: "Product showcase",
    description: "Put the details and features in the spotlight.",
  },
  {
    id: "ugc_advertisement",
    name: "UGC advertisement",
    description: "A compelling hook, clear benefits, and a call to action.",
  },
] as const;
export const scriptSchema = z.string().trim().min(20).max(1200);
export const generateSchema = z.object({
  productId: z.string().min(1).max(150),
  avatarId: z.string().min(1).max(100),
  videoType: videoTypeSchema,
  script: scriptSchema,
  approved: z.literal(true),
  rightsConfirmed: z.literal(true),
  claimsConfirmed: z.literal(true),
  campaignId: z.string().uuid().nullable().optional(),
  requestId: z.string().uuid(),
});
export const scriptRequestSchema = z.object({
  productId: z.string().min(1).max(150),
  videoType: videoTypeSchema,
});
export const avatarSchema = z.object({
  id: z.string().min(1).max(100),
  name: z.string().min(1),
  description: z.string(),
  imageUrl: z.string().url().startsWith("https://"),
  voiceId: z.string().min(1),
  rightsConfirmed: z.literal(true),
});
export type Avatar = z.infer<typeof avatarSchema>;
export interface ProductSnapshot {
  id: string;
  brandProfileId: string;
  brandName: string;
  name: string;
  description: string;
  imageUrl: string;
  price?: string;
  features: string[];
  brandColor: string;
  logoUrl?: string;
}
export const activeStatuses = [
  "queued",
  "submitting_presenter",
  "presenter",
  "submitting_render",
  "rendering",
  "storing",
] as const;
export type VideoStatus =
  (typeof activeStatuses)[number] | "completed" | "failed" | "needs_review";
export interface VideoView {
  id: string;
  product: ProductSnapshot;
  avatarName: string;
  script: string;
  videoType: VideoType;
  status: VideoStatus;
  error: string | null;
  videoUrl: string | null;
  thumbnailUrl: string | null;
  campaignId: string | null;
  estimatedCostUsd: string | null;
  createdAt: string;
  completedAt: string | null;
}
