/** Private single-workspace pilot; never grants access to the rest of the app. */
export function pilotEnabled() { return process.env.UGC_PILOT_MODE === "true"; }
export function pilotIdentity() {
  const userId = process.env.UGC_PILOT_USER_ID;
  const workspaceId = process.env.UGC_PILOT_WORKSPACE_ID;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return userId && workspaceId && uuid.test(userId) && uuid.test(workspaceId) ? { userId, workspaceId } : null;
}
export async function pilotAuthorized(headers: Headers) {
  const password = process.env.UGC_PILOT_PASSWORD || "";
  if (!pilotEnabled() || password.length < 24 || !pilotIdentity()) return false;
  const value = headers.get("authorization") || "";
  if (!value.startsWith("Basic ") || value.length > 2048) return false;
  let supplied: string;
  try { supplied = atob(value.slice(6)); } catch { return false; }
  const digest = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([digest(supplied), digest(`pilot:${password}`)]);
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
  if (difference !== 0) return false;
  // Browser Basic credentials are ambient: reject cross-origin state changes.
  const origin = headers.get("origin");
  if (origin && origin !== process.env.NEXT_PUBLIC_APP_URL) return false;
  if (headers.get("sec-fetch-site") === "cross-site") return false;
  return true;
}
