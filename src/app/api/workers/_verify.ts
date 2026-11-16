/**
 * Shared QStash signature verification helper for all worker routes.
 */
import { NextRequest, NextResponse } from "next/server";
import { verifyQStashSignature } from "@/lib/queue";

export async function verifyWorkerRequest(
  req: NextRequest,
): Promise<{ valid: boolean; body: Record<string, unknown> }> {
  // In local dev (no signing keys), skip verification
  if (!process.env.QSTASH_CURRENT_SIGNING_KEY) {
    const body = await req.json();
    return { valid: true, body };
  }

  const cloned = req.clone();
  const isValid = await verifyQStashSignature(cloned);
  if (!isValid) {
    return { valid: false, body: {} };
  }

  const body = await req.json();
  return { valid: true, body };
}

export function unauthorized() {
  return NextResponse.json({ error: "Invalid QStash signature" }, { status: 401 });
}
