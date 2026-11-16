import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/config";
import { startAudienceResearch } from "@/lib/audience-research";
import { getQueue } from "@/lib/queue";
import { db } from "@/lib/db";
import { audienceResearch, personas, audienceGaps } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { brandProfileId, brandName, competitors } = await req.json();
  const workspaceId = req.headers.get("x-workspace-id");
  if (!workspaceId) {
    return NextResponse.json({ error: "Workspace required" }, { status: 400 });
  }

  const researchId = await startAudienceResearch(
    workspaceId,
    brandProfileId,
    session.user.id,
    brandName,
    competitors,
  );

  await getQueue("audienceResearch").add("audience-research", {
    researchId,
    userId: session.user.id,
    workspaceId,
    brandName,
    competitors,
  });

  return NextResponse.json({ researchId, status: "queued" });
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

  const researchList = await db
    .select()
    .from(audienceResearch)
    .where(eq(audienceResearch.workspaceId, workspaceId));

  const url = new URL(req.url);
  const researchId = url.searchParams.get("id");

  if (researchId) {
    const [research] = await db
      .select()
      .from(audienceResearch)
      .where(eq(audienceResearch.id, researchId))
      .limit(1);

    const personaList = await db
      .select()
      .from(personas)
      .where(eq(personas.researchId, researchId));

    const gaps = await db
      .select()
      .from(audienceGaps)
      .where(eq(audienceGaps.researchId, researchId));

    return NextResponse.json({ research, personas: personaList, gaps });
  }

  return NextResponse.json({ items: researchList });
}
