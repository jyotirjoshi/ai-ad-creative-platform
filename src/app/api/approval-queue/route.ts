import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/config";
import { getPendingQueue, decideOnAsset } from "@/lib/approval-queue";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const workspaceId = req.headers.get("x-workspace-id");
  if (!workspaceId) {
    return NextResponse.json({ error: "Workspace required" }, { status: 400 });
  }

  const items = await getPendingQueue(workspaceId);
  return NextResponse.json({ items });
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const workspaceId = req.headers.get("x-workspace-id");
  if (!workspaceId) {
    return NextResponse.json({ error: "Workspace required" }, { status: 400 });
  }

  const { queueItemId, assetId, decision, reason } = await req.json();

  await decideOnAsset(
    queueItemId,
    assetId,
    workspaceId,
    session.user.id,
    decision,
    reason,
  );

  return NextResponse.json({ status: "updated", decision });
}
