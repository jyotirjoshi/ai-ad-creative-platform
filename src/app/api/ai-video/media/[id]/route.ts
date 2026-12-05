import { NextResponse } from "next/server";
import { context, HttpError, ownedVideo, route } from "@/lib/ai-video/access";
import { videoObjectUrl } from "@/lib/image/storage";
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return route(async () => {
    // Studio fetches an authorized download URL with the workspace header, then navigates to that URL.
    const job = await ownedVideo((await params).id, await context(req));
    const thumbnail = new URL(req.url).searchParams.has("thumbnail");
    const key = thumbnail ? job.thumbnailKey : job.storageKey;
    if (job.status !== "completed" || !key)
      throw new HttpError(409, "Video is not ready");
    return NextResponse.json({
      url: await videoObjectUrl(
        key,
        thumbnail ? undefined : `inbff-${job.id}.mp4`,
      ),
    });
  });
}
