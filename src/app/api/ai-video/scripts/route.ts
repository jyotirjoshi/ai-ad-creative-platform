import { NextResponse } from "next/server";
import { context, HttpError, ownedProduct, route } from "@/lib/ai-video/access";
import { scriptRequestSchema } from "@/lib/ai-video/contracts";
import { draftScript } from "@/lib/ai-video/providers";
import { rateLimit } from "@/lib/ai-video/limits";
export const maxDuration = 60;
export async function POST(req: Request) {
  return route(async () => {
    const ctx = await context(req);
    const input = scriptRequestSchema.parse(await req.json());
    const product = await ownedProduct(ctx.workspaceId, input.productId);
    if (!process.env.GEMINI_API_KEY && !process.env.OPENAI_API_KEY)
      throw new HttpError(
        503,
        "Script drafting is not configured. Add GEMINI_API_KEY or OPENAI_API_KEY, or write a script manually.",
      );
    await rateLimit(ctx.userId, "script-minute", 5, 60_000);
    await rateLimit(ctx.userId, "script-day", 50, 86_400_000);
    return NextResponse.json(await draftScript(product, input.videoType));
  });
}
