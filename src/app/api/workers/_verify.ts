/**
 * Shared QStash signature verification helper for all worker routes.
 */
import { NextRequest, NextResponse } from "next/server";
import { verifyQStashSignature } from "@/lib/queue";

export async function verifyWorkerRequest(
  req: NextRequest,
): Promise<{ valid: boolean; body: Record<string, unknown> }> {
  // Missing configuration must never expose paid workers to unsigned requests.
  if (!process.env.QSTASH_CURRENT_SIGNING_KEY || !process.env.QSTASH_NEXT_SIGNING_KEY) {
    return { valid: false, body: {} };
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
