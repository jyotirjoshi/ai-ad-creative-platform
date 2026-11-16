import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/config";
import { getQueue } from "@/lib/queue";
import { searchAdRadar } from "@/lib/meta/ad-library";
import { db } from "@/lib/db";
import { adRadarItems } from "@/lib/db/schema";
import { eq, desc } from "drizzle-orm";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchTerm } = await req.json();
  const workspaceId = req.headers.get("x-workspace-id");
  if (!workspaceId) {
    return NextResponse.json({ error: "Workspace required" }, { status: 400 });
  }

  await getQueue("adRadar").add("ad-radar-crawl", {
    workspaceId,
    searchTerm,
  });

  return NextResponse.json({ status: "queued" });
}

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
  const brandName = url.searchParams.get("brand") ?? undefined;
  const format = url.searchParams.get("format") ?? undefined;
  const onlyWinners = url.searchParams.get("winners") === "true";

  if (brandName || format || onlyWinners) {
    const results = await searchAdRadar(workspaceId, { brandName, format, onlyWinners });
    return NextResponse.json({ items: results });
  }

  const items = await db
    .select()
    .from(adRadarItems)
    .where(eq(adRadarItems.workspaceId, workspaceId))
    .orderBy(desc(adRadarItems.createdAt))
    .limit(100);

  return NextResponse.json({ items });
}
