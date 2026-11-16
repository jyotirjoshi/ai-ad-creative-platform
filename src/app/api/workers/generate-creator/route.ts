import { NextRequest, NextResponse } from "next/server";
import { verifyWorkerRequest, unauthorized } from "../_verify";
import { generateCreator } from "@/lib/ai-creators";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const { valid, body } = await verifyWorkerRequest(req);
  if (!valid) return unauthorized();

  const { workspaceId, userId, spec } = body as {
    workspaceId: string;
    userId: string;
    spec: Parameters<typeof generateCreator>[2];
  };

  const creatorId = await generateCreator(workspaceId, userId, spec);
  return NextResponse.json({ ok: true, creatorId });
}
