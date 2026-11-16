import { NextRequest, NextResponse } from "next/server";
import { verifyWorkerRequest, unauthorized } from "../_verify";
import { processAudienceResearch } from "@/lib/audience-research";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const { valid, body } = await verifyWorkerRequest(req);
  if (!valid) return unauthorized();

  const { researchId, userId, workspaceId, brandName, competitors } = body as {
    researchId: string;
    userId: string;
    workspaceId: string;
    brandName: string;
    competitors: string[];
  };

  await processAudienceResearch(researchId, userId, workspaceId, brandName, competitors);
  return NextResponse.json({ ok: true });
}
