import { NextResponse } from "next/server";
import { context, ownedVideo, route } from "@/lib/ai-video/access";
import { videoView } from "@/lib/ai-video/views";
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return route(async () =>
    NextResponse.json({
      video: await videoView(
        await ownedVideo((await params).id, await context(req)),
      ),
    }),
  );
}
