import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/config";
import { schedulePost, getCalendar, autoFillCalendar } from "@/lib/content-calendar";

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
  const startDate = url.searchParams.get("start");
  const endDate = url.searchParams.get("end");

  if (startDate && endDate) {
    const events = await getCalendar(
      workspaceId,
      new Date(startDate),
      new Date(endDate),
    );
    return NextResponse.json({ events });
  }

  // Default to current week
  const now = new Date();
  const weekEnd = new Date();
  weekEnd.setDate(weekEnd.getDate() + 7);
  const events = await getCalendar(workspaceId, now, weekEnd);
  return NextResponse.json({ events });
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

  const { assetId, scheduledAt, platform, caption } = await req.json();

  const eventId = await schedulePost({
    workspaceId,
    assetId,
    scheduledAt: new Date(scheduledAt),
    platform,
    caption,
  });

  return NextResponse.json({ eventId, status: "scheduled" });
}

export async function PUT(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const workspaceId = req.headers.get("x-workspace-id");
  if (!workspaceId) {
    return NextResponse.json({ error: "Workspace required" }, { status: 400 });
  }

  const { action } = await req.json();
  if (action === "auto-fill") {
    const filled = await autoFillCalendar(workspaceId);
    return NextResponse.json({ filled });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
