import { storeVideoObject } from "@/lib/image/storage";
import { providerMediaUrl } from "./security";

async function download(
  url: string,
  maxBytes: number,
  kind: "video" | "image",
) {
  const response = await fetch(providerMediaUrl(url), {
    redirect: "error",
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok || !response.body) throw new Error("Render download failed");
  const contentType = response.headers.get("content-type") || "";
  if (
    kind === "video"
      ? !contentType.startsWith("video/mp4")
      : !/^image\/(jpeg|png)/.test(contentType)
  )
    throw new Error("Unexpected media type");
  if (Number(response.headers.get("content-length")) > maxBytes)
    throw new Error("Rendered file is too large");
  const chunks: Uint8Array[] = [];
  let total = 0;
  for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
    total += chunk.byteLength;
    if (total > maxBytes) {
      throw new Error("Rendered file is too large");
    }
    chunks.push(chunk);
  }
  const buffer = Buffer.concat(chunks);
  if (kind === "video" && buffer.subarray(4, 8).toString() !== "ftyp")
    throw new Error("Not an MP4 container");
  return { buffer, contentType: contentType.split(";")[0] };
}
export async function persistRender(
  workspaceId: string,
  id: string,
  url: string,
  thumbnail?: string | null,
) {
  const storageKey = `${workspaceId}/ai-videos/${id}.mp4`;
  const video = await download(url, 100 * 1024 * 1024, "video");
  await storeVideoObject(storageKey, video.buffer, video.contentType);
  let thumbnailKey: string | null = null;
  if (thumbnail) {
    const image = await download(thumbnail, 10 * 1024 * 1024, "image");
    thumbnailKey = `${workspaceId}/ai-videos/${id}.${image.contentType === "image/png" ? "png" : "jpg"}`;
    await storeVideoObject(thumbnailKey, image.buffer, image.contentType);
  }
  return { storageKey, thumbnailKey };
}
