import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { ProductEntry } from "../db/schema";

export function productKey(brandId: string, product: ProductEntry) {
  // Content-derived identity survives catalog reordering. Generation freezes the full product snapshot.
  return `${brandId}:${createHash("sha256")
    .update(
      JSON.stringify([
        product.name,
        product.description,
        product.imageUrl || "",
        product.price || "",
        product.features || [],
      ]),
    )
    .digest("hex")
    .slice(0, 24)}`;
}
export function callbackSignature(
  id: string,
  provider: string,
  expires: string,
  secret: string,
) {
  return createHmac("sha256", secret)
    .update(`${id}:${provider}:${expires}`)
    .digest("hex");
}
export function verifyCallback(
  id: string,
  provider: string,
  expires: string,
  signature: string,
  secret: string,
  now = Date.now(),
) {
  if (
    !secret ||
    !/^\d+$/.test(expires) ||
    Number(expires) < now ||
    !/^[a-f0-9]{64}$/.test(signature)
  )
    return false;
  const expected = callbackSignature(id, provider, expires, secret);
  return timingSafeEqual(
    Buffer.from(signature, "hex"),
    Buffer.from(expected, "hex"),
  );
}
export function callbackUrl(id: string, provider: "heygen" | "creatomate") {
  const expires = String(Date.now() + 48 * 60 * 60 * 1000);
  const secret = process.env.AI_VIDEO_WEBHOOK_SECRET;
  if (!secret || secret.length < 32)
    throw new Error("Webhook secret is not configured");
  const url = new URL("/api/ai-video/webhook", process.env.NEXT_PUBLIC_APP_URL);
  url.search = new URLSearchParams({
    id,
    provider,
    expires,
    signature: callbackSignature(id, provider, expires, secret),
  }).toString();
  return url.toString();
}
export function safeAssetUrl(value: string) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password)
    throw new Error("Asset must use HTTPS");
  return url.toString();
}
// Only provider-owned media hosts may be downloaded by the server; never fetch callback payload URLs.
export function providerMediaUrl(value: string) {
  const url = new URL(safeAssetUrl(value));
  const suffixes = ["creatomate.com"];
  if (
    !suffixes.some(
      (host) => url.hostname === host || url.hostname.endsWith(`.${host}`),
    )
  )
    throw new Error("Unexpected render media host");
  return url.toString();
}
export function claimWarning(script: string) {
  return /\b(i (?:used|tried|bought|love)|my (?:results|experience)|guaranteed|cures?|clinically proven|100% safe)\b/i.test(
    script,
  )
    ? "Remove personal testimonials or unsupported guarantees. Describe verified product features instead."
    : null;
}
