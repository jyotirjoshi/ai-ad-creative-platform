/**
 * rembg integration — removes backgrounds from product images.
 * On Vercel: calls a hosted rembg HTTP service (REMBG_API_URL env var).
 * Local dev fallback: same HTTP API running in Docker.
 *
 * rembg HTTP API: docker run -p 7000:7000 danielgatis/rembg s
 */

export interface RemoveBgOptions {
  model?: "u2net" | "u2netp" | "isnet-general-use";
}

const REMBG_URL = process.env.REMBG_API_URL || "http://localhost:7000";

/**
 * Remove the background from an image buffer via the rembg HTTP API.
 * Returns a PNG buffer with transparency.
 */
export async function removeBackground(
  imageBuffer: Buffer,
  opts?: RemoveBgOptions,
): Promise<Buffer> {
  const formData = new FormData();
  const blob = new Blob([new Uint8Array(imageBuffer)], { type: "image/png" });
  formData.append("file", blob, "image.png");
  if (opts?.model) formData.append("model", opts.model);

  const response = await fetch(`${REMBG_URL}/api/remove`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    throw new Error(`rembg API error: ${response.status} ${await response.text()}`);
  }

  return Buffer.from(await response.arrayBuffer());
}

/**
 * Download an image from a URL and remove its background.
 */
export async function downloadAndRemoveBg(
  imageUrl: string,
): Promise<{ buffer: Buffer; originalUrl: string }> {
  const response = await fetch(imageUrl);
  if (!response.ok) throw new Error(`Failed to download image: ${response.status}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  const cleaned = await removeBackground(buffer);
  return { buffer: cleaned, originalUrl: imageUrl };
}

/**
 * Remove backgrounds from multiple images in parallel (capped at concurrency).
 */
export async function batchRemoveBackground(
  imageUrls: string[],
  concurrency = 3,
): Promise<Array<{ buffer: Buffer; originalUrl: string; error?: string }>> {
  const results: Array<{ buffer: Buffer; originalUrl: string; error?: string }> = [];
  for (let i = 0; i < imageUrls.length; i += concurrency) {
    const batch = imageUrls.slice(i, i + concurrency);
    const settled = await Promise.allSettled(batch.map(downloadAndRemoveBg));
    settled.forEach((r, j) => {
      if (r.status === "fulfilled") {
        results.push(r.value);
      } else {
        results.push({
          buffer: Buffer.alloc(0),
          originalUrl: batch[j],
          error: r.reason instanceof Error ? r.reason.message : String(r.reason),
        });
      }
    });
  }
  return results;
}
