import { convertToModelMessages } from "ai";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/config";
import { runCampaignPlanner } from "@/lib/campaign-planner/agent";
import { db } from "@/lib/db";
import { campaigns } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const workspaceId = req.headers.get("x-workspace-id");
  if (!workspaceId) {
    return NextResponse.json({ error: "Workspace required" }, { status: 400 });
  }

  const { messages, brandProfileId, researchId } = await req.json();

  const result = await runCampaignPlanner(await convertToModelMessages(messages), {
    workspaceId,
    brandProfileId,
    researchId,
    userId: session.user.id,
  });

  return result.toUIMessageStreamResponse();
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

  const campaignList = await db
    .select()
    .from(campaigns)
    .where(eq(campaigns.workspaceId, workspaceId));

  return NextResponse.json({ campaigns: campaignList });
}
