/**
 * Object Storage — S3-compatible (AWS S3 or Cloudflare R2).
 * Replaces local disk storage for Vercel compatibility.
 *
 * Set env vars:
 *   STORAGE_PROVIDER=s3|r2
 *   AWS_S3_BUCKET / R2_BUCKET
 *   AWS_REGION
 *   AWS_ACCESS_KEY_ID / R2_ACCESS_KEY_ID
 *   AWS_SECRET_ACCESS_KEY / R2_SECRET_ACCESS_KEY
 *   R2_ACCOUNT_ID (R2 only)
 *   STORAGE_PUBLIC_URL  (CDN or public bucket URL prefix)
 */

import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

function getClient(): S3Client {
  const isR2 = process.env.STORAGE_PROVIDER === "r2";

  if (isR2) {
    return new S3Client({
      region: "auto",
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID!,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
      },
    });
  }

  return new S3Client({
    region: process.env.AWS_REGION || "us-east-1",
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
    },
  });
}

function getBucket(): string {
  return (
    process.env.STORAGE_PROVIDER === "r2"
      ? process.env.R2_BUCKET
      : process.env.AWS_S3_BUCKET
  ) || "adcreative";
}

/**
 * Upload an image/video buffer to S3/R2.
 * Returns the public URL.
 */
export async function saveImage(
  buffer: Buffer,
  workspaceId: string,
  category: string,
  filename: string,
): Promise<string> {
  const client = getClient();
  const bucket = getBucket();
  const key = `${workspaceId}/${category}/${filename}`;

  const contentType = filename.endsWith(".mp4")
    ? "video/mp4"
    : filename.endsWith(".wav")
      ? "audio/wav"
      : filename.endsWith(".png")
        ? "image/png"
        : "image/jpeg";

  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: buffer,
      ContentType: contentType,
    }),
  );

  const baseUrl = process.env.STORAGE_PUBLIC_URL?.replace(/\/$/, "");
  if (baseUrl) {
    return `${baseUrl}/${key}`;
  }

  // Fallback: generate a 1-hour presigned URL
  return getSignedUrl(
    client,
    new GetObjectCommand({ Bucket: bucket, Key: key }),
    { expiresIn: 3600 },
  );
}

/**
 * Delete a stored file by its full URL or S3 key.
 */
export async function deleteImage(urlOrKey: string): Promise<void> {
  const client = getClient();
  const bucket = getBucket();

  // Extract key from URL if full URL passed
  const baseUrl = process.env.STORAGE_PUBLIC_URL?.replace(/\/$/, "");
  const key = baseUrl && urlOrKey.startsWith(baseUrl)
    ? urlOrKey.replace(`${baseUrl}/`, "")
    : urlOrKey;

  await client.send(
    new DeleteObjectCommand({ Bucket: bucket, Key: key }),
  );
}

/**
 * Generate a short-lived presigned upload URL (for direct browser uploads).
 */
export async function getUploadUrl(
  workspaceId: string,
  category: string,
  filename: string,
  contentType: string,
): Promise<{ uploadUrl: string; publicUrl: string }> {
  const client = getClient();
  const bucket = getBucket();
  const key = `${workspaceId}/${category}/${filename}`;

  const uploadUrl = await getSignedUrl(
    client,
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      ContentType: contentType,
    }),
    { expiresIn: 300 }, // 5 minutes to upload
  );

  const baseUrl = process.env.STORAGE_PUBLIC_URL?.replace(/\/$/, "");
  const publicUrl = baseUrl ? `${baseUrl}/${key}` : key;

  return { uploadUrl, publicUrl };
}

/** Private, durable AI-video storage. Persist keys, never expiring signed URLs. */
export async function storeVideoObject(key: string, body: Buffer, contentType: string) {
  await getClient().send(new PutObjectCommand({ Bucket: getBucket(), Key: key, Body: body, ContentType: contentType }));
}
export async function videoObjectUrl(key: string, downloadName?: string) {
  return getSignedUrl(getClient(), new GetObjectCommand({
    Bucket: getBucket(), Key: key,
    ...(downloadName ? { ResponseContentDisposition: `attachment; filename="${downloadName}"` } : {}),
  }), { expiresIn: 900 });
}
