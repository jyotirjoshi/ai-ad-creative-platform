import { NextRequest, NextResponse } from "next/server";
import { verifyWorkerRequest, unauthorized } from "../_verify";
import { remixAd } from "@/lib/remix";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const { valid, body } = await verifyWorkerRequest(req);
  if (!valid) return unauthorized();

  const { sourceImageUrl, workspaceId, userId, brandProfileId } = body as {
    sourceImageUrl: string;
    workspaceId: string;
    userId: string;
    brandProfileId: string;
  };

  const assetId = await remixAd(sourceImageUrl, workspaceId, userId, brandProfileId);
  return NextResponse.json({ ok: true, assetId });
}
