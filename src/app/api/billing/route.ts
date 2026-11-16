import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/config";
import { getWorkspaceUsage, upgradePlan } from "@/lib/billing/plans";
import { getRemainingCredits } from "@/lib/billing/credits";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const workspaceId = req.headers.get("x-workspace-id");
  if (!workspaceId) {
    return NextResponse.json({ error: "Workspace required" }, { status: 400 });
  }

  const usage = await getWorkspaceUsage(workspaceId);
  const remainingCredits = await getRemainingCredits(session.user.id);

  return NextResponse.json({ ...usage, remainingCredits });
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

  const { plan } = await req.json();
  const checkoutUrl = await upgradePlan(session.user.id, workspaceId, plan);
  return NextResponse.json({ checkoutUrl });
}
