import { convertToModelMessages } from "ai";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/config";
import { runChatAgent } from "@/lib/chat-agent";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const workspaceId = req.headers.get("x-workspace-id");
  if (!workspaceId) {
    return NextResponse.json({ error: "Workspace required" }, { status: 400 });
  }

  const { messages } = await req.json();

  const result = await runChatAgent(await convertToModelMessages(messages), {
    workspaceId,
    userId: session.user.id,
  });

  return result.toUIMessageStreamResponse();
}
