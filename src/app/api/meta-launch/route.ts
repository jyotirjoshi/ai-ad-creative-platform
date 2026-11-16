import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/config";
import { getQueue } from "@/lib/queue";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const workspaceId = req.headers.get("x-workspace-id");
  if (!workspaceId) {
    return NextResponse.json({ error: "Workspace required" }, { status: 400 });
  }

  const { campaignId, budgetDaily } = await req.json();

  await getQueue("metaLaunch").add("meta-launch", {
    workspaceId,
    campaignId,
    userId: session.user.id,
    budgetDaily,
  });

  return NextResponse.json({ status: "queued" });
}
