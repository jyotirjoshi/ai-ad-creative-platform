import { NextRequest, NextResponse } from "next/server";
import { verifyWorkerRequest, unauthorized } from "../_verify";
import { bulkMetaLaunch } from "@/lib/meta/marketing-api";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const { valid, body } = await verifyWorkerRequest(req);
  if (!valid) return unauthorized();

  const { workspaceId, campaignId, userId, budgetDaily } = body as {
    workspaceId: string;
    campaignId: string;
    userId: string;
    budgetDaily: number;
  };

  const launchId = await bulkMetaLaunch({ workspaceId, campaignId, userId, budgetDaily });
  return NextResponse.json({ ok: true, launchId });
}
