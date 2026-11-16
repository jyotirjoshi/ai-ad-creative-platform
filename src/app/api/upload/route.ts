import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/config";
import { saveImage } from "@/lib/image/storage";
import { nanoid } from "nanoid";

/**
 * File upload endpoint — accepts image/video uploads for remix.
 */

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const workspaceId = req.headers.get("x-workspace-id");
  if (!workspaceId) {
    return NextResponse.json({ error: "Workspace required" }, { status: 400 });
  }

  const formData = await req.formData();
  const file = formData.get("file") as File;

  if (!file) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }

  // Validate file type
  const allowedTypes = [
    "image/png",
    "image/jpeg",
    "image/webp",
    "video/mp4",
  ];
  if (!allowedTypes.includes(file.type)) {
    return NextResponse.json({ error: "Unsupported file type" }, { status: 400 });
  }

  // Limit to 10MB
  if (file.size > 10 * 1024 * 1024) {
    return NextResponse.json({ error: "File too large (max 10MB)" }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const ext = file.name.split(".").pop() || "png";
  const filename = `${nanoid()}.${ext}`;
  const category = file.type.startsWith("video/") ? "uploads-video" : "uploads";

  const url = await saveImage(buffer, workspaceId, category, filename);

  return NextResponse.json({ url });
}
