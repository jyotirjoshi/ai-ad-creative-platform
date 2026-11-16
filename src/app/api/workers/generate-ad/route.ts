import { NextRequest, NextResponse } from "next/server";
import { verifyWorkerRequest, unauthorized } from "../_verify";
import { generateStaticAd } from "@/lib/static-ad";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const { valid, body } = await verifyWorkerRequest(req);
  if (!valid) return unauthorized();

  const { conceptId, workspaceId, userId, brandProfileId, variantCount } = body as {
    conceptId: string;
    workspaceId: string;
    userId: string;
    brandProfileId: string;
    variantCount?: number;
  };

  const assetIds = await generateStaticAd(
    conceptId,
    workspaceId,
    userId,
    brandProfileId,
    variantCount ?? 3,
  );
  return NextResponse.json({ ok: true, assetIds });
}
