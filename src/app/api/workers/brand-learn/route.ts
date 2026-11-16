import { NextRequest, NextResponse } from "next/server";
import { verifyWorkerRequest, unauthorized } from "../_verify";
import { processBrandLearning } from "@/lib/brand-learning";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const { valid, body } = await verifyWorkerRequest(req);
  if (!valid) return unauthorized();

  const { profileId, userId, workspaceId, url } = body as {
    profileId: string;
    userId: string;
    workspaceId: string;
    url: string;
  };

  await processBrandLearning(profileId, userId, workspaceId, url);
  return NextResponse.json({ ok: true });
}
