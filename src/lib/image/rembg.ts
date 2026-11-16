/**
 * rembg integration — removes backgrounds from product images.
 * Runs locally via the rembg-node package.
 */

import sharp from "sharp";

export interface RemoveBgOptions {
  alphaMatting?: boolean;
  alphaMattingForegroundThreshold?: number;
  alphaMattingBackgroundThreshold?: number;
}

/**
 * Remove the background from an image buffer.
 * Returns a PNG buffer with transparency.
 */
export async function removeBackground(
  imageBuffer: Buffer,
  opts?: RemoveBgOptions,
): Promise<Buffer> {
  // Dynamic import so the package isn't required at module load
  const { remove } = await import("rembg-node");
  const input = sharp(imageBuffer);
  const output = await remove(input, {
    alphaMatting: opts?.alphaMatting ?? false,
    alphaMattingForegroundThreshold: opts?.alphaMattingForegroundThreshold ?? 240,
    alphaMattingBackgroundThreshold: opts?.alphaMattingBackgroundThreshold ?? 10,
  });
  return output.png().toBuffer();
}

/**
 * Download an image from a URL and remove its background.
 */
export async function downloadAndRemoveBg(
  imageUrl: string,
): Promise<{ buffer: Buffer; originalUrl: string }> {
  const response = await fetch(imageUrl);
  if (!response.ok) {
    throw new Error(`Failed to download image: ${response.status}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  const cleaned = await removeBackground(buffer);
  return { buffer: cleaned, originalUrl: imageUrl };
}

/**
 * Remove backgrounds from multiple images in parallel.
 */
export async function batchRemoveBackground(
  imageUrls: string[],
  concurrency = 3,
): Promise<Array<{ buffer: Buffer; originalUrl: string; error?: string }>> {
  const results: Array<{ buffer: Buffer; originalUrl: string; error?: string }> = [];
  // Process in batches to avoid memory issues
  for (let i = 0; i < imageUrls.length; i += concurrency) {
    const batch = imageUrls.slice(i, i + concurrency);
    const batchResults = await Promise.allSettled(
      batch.map((url) => downloadAndRemoveBg(url)),
    );
    for (let j = 0; j < batchResults.length; j++) {
      const r = batchResults[j];
      if (r.status === "fulfilled") {
        results.push(r.value);
      } else {
        results.push({
          buffer: Buffer.alloc(0),
          originalUrl: batch[j],
          error: r.reason instanceof Error ? r.reason.message : String(r.reason),
        });
      }
    }
  }
  return results;
}
