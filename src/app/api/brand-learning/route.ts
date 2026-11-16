import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/config";
import { startBrandLearning } from "@/lib/brand-learning";
import { getQueue } from "@/lib/queue";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { url } = await req.json();
  if (!url || typeof url !== "string") {
    return NextResponse.json({ error: "URL is required" }, { status: 400 });
  }

  // Validate URL
  try {
    new URL(url);
  } catch {
    return NextResponse.json({ error: "Invalid URL" }, { status: 400 });
  }

  const workspaceId = req.headers.get("x-workspace-id");
  if (!workspaceId) {
    return NextResponse.json({ error: "Workspace required" }, { status: 400 });
  }

  const profileId = await startBrandLearning(
    session.user.id,
    workspaceId,
    url,
  );

  // Queue the background job
  await getQueue("brandLearn").add("brand-learn", {
    profileId,
    userId: session.user.id,
    workspaceId,
    url,
  });

  return NextResponse.json({ profileId, status: "queued" });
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

  const { getWorkspaceBrandProfiles } = await import("@/lib/brand-learning/extractor");
  const profiles = await getWorkspaceBrandProfiles(workspaceId);
  return NextResponse.json({ profiles });
}
