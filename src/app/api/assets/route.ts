import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/config";
import { db } from "@/lib/db";
import { generatedAssets } from "@/lib/db/schema";
import { eq, desc } from "drizzle-orm";

/**
 * GET /api/assets — list generated assets for a workspace.
 * Supports filtering by type, status, campaignId.
 */
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const workspaceId = req.headers.get("x-workspace-id");
  if (!workspaceId) {
    return NextResponse.json({ error: "Workspace required" }, { status: 400 });
  }

  const url = new URL(req.url);
  const type = url.searchParams.get("type");
  const status = url.searchParams.get("status");
  const campaignId = url.searchParams.get("campaignId");

  let query = db
    .select()
    .from(generatedAssets)
    .where(eq(generatedAssets.workspaceId, workspaceId))
    .orderBy(desc(generatedAssets.createdAt))
    .limit(100);

  const items = await query;

  type Asset = typeof items[0];
  let filtered: Asset[] = items;
  if (type) filtered = filtered.filter((a: Asset) => a.type === type);
  if (status) filtered = filtered.filter((a: Asset) => a.status === status);
  if (campaignId) filtered = filtered.filter((a: Asset) => a.campaignId === campaignId);

  return NextResponse.json({ assets: filtered });
}
