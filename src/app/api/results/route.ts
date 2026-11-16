import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/config";
import { getResultsSummary } from "@/lib/results";
import { getWorkspaceLearnings } from "@/lib/learning-loop";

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

  if (type === "learnings") {
    const learnings = await getWorkspaceLearnings(workspaceId);
    return NextResponse.json({ learnings });
  }

  const results = await getResultsSummary(workspaceId);
  return NextResponse.json({ results });
}
