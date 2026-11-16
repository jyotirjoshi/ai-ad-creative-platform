import { NextRequest, NextResponse } from "next/server";
import { verifyWorkerRequest, unauthorized } from "../_verify";
import { generateUgcVideo } from "@/lib/ugc-video";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const { valid, body } = await verifyWorkerRequest(req);
  if (!valid) return unauthorized();

  const {
    conceptId, creatorId, workspaceId, userId,
    brandName, product, hook, persona, toneWords, duration,
  } = body as {
    conceptId: string;
    creatorId: string;
    workspaceId: string;
    userId: string;
    brandName: string;
    product: string;
    hook: string;
    persona: string;
    toneWords: string[];
    duration: number;
  };

  const assetId = await generateUgcVideo(
    conceptId, creatorId, workspaceId, userId,
    brandName, product, hook, persona, toneWords, duration,
  );
  return NextResponse.json({ ok: true, assetId });
}
