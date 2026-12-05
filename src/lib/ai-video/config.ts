import { z } from "zod";
import { avatarSchema } from "./contracts";

export function avatars() {
  const result = z
    .array(avatarSchema)
    .max(12)
    .safeParse(JSON.parse(process.env.AI_VIDEO_AVATARS_JSON || "[]"));
  if (!result.success)
    throw new Error("Invalid AI_VIDEO_AVATARS_JSON configuration");
  if (new Set(result.data.map((a) => a.id)).size !== result.data.length)
    throw new Error("Duplicate avatar IDs");
  return result.data;
}
export function readiness() {
  const missing: string[] = [];
  if (!process.env.GEMINI_API_KEY && !process.env.OPENAI_API_KEY) missing.push("GEMINI_API_KEY or OPENAI_API_KEY");
  for (const key of [
    "HEYGEN_API_KEY",
    "CREATOMATE_API_KEY",
    "AI_VIDEO_WEBHOOK_SECRET",
    "QSTASH_TOKEN",
    "QSTASH_CURRENT_SIGNING_KEY",
    "QSTASH_NEXT_SIGNING_KEY",
    "NEXT_PUBLIC_APP_URL",
    "CRON_SECRET",
  ]) {
    if (!process.env[key]) missing.push(key);
  }
  if (
    (process.env.AI_VIDEO_WEBHOOK_SECRET || "").length < 32 &&
    !missing.includes("AI_VIDEO_WEBHOOK_SECRET")
  )
    missing.push("AI_VIDEO_WEBHOOK_SECRET (at least 32 characters)");
  try {
    if (!avatars().length) missing.push("AI_VIDEO_AVATARS_JSON");
  } catch {
    missing.push("AI_VIDEO_AVATARS_JSON (invalid)");
  }
  const keys =
    process.env.STORAGE_PROVIDER === "r2"
      ? [
          "R2_BUCKET",
          "R2_ACCOUNT_ID",
          "R2_ACCESS_KEY_ID",
          "R2_SECRET_ACCESS_KEY",
        ]
      : ["AWS_S3_BUCKET", "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY"];
  for (const key of keys) if (!process.env[key]) missing.push(key);
  if (
    process.env.NEXT_PUBLIC_APP_URL &&
    !process.env.NEXT_PUBLIC_APP_URL.startsWith("https://")
  )
    missing.push("NEXT_PUBLIC_APP_URL (public HTTPS URL required)");
  const rate = Number(process.env.AI_VIDEO_ESTIMATED_USD_PER_MINUTE);
  return {
    ready: missing.length === 0,
    missing,
    scriptsReady: Boolean(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY),
    estimatedUsdPerMinute: Number.isFinite(rate) && rate > 0 ? rate : null,
  };
}
