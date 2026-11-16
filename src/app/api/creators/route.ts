import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/config";
import { getQueue } from "@/lib/queue";
import { listCreators } from "@/lib/ai-creators";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const workspaceId = req.headers.get("x-workspace-id");
  if (!workspaceId) {
    return NextResponse.json({ error: "Workspace required" }, { status: 400 });
  }

  const spec = await req.json();

  await getQueue("generateCreator").add("generate-creator", {
    workspaceId,
    userId: session.user.id,
    spec,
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

  const creators = await listCreators(workspaceId);
  return NextResponse.json({ creators });
}
