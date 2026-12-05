import { NextResponse } from "next/server";
import { context, route } from "@/lib/ai-video/access";
import { avatars, readiness } from "@/lib/ai-video/config";
export async function GET(req: Request) {
  return route(async () => {
    await context(req);
    const setup = readiness();
    let library: ReturnType<typeof avatars> = [];
    try {
      library = avatars();
    } catch {
      /* Expose setup instructions without enabling generation. */
    }
    return NextResponse.json({
      avatars: library.map(({ id, name, description, imageUrl }) => ({
        id,
        name,
        description,
        imageUrl,
      })),
      setup,
    });
  });
}
