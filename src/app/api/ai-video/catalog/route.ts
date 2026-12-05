import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { campaigns } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { catalog, context, route } from "@/lib/ai-video/access";
export async function GET(req: Request) {
  return route(async () => {
    const ctx = await context(req);
    const [products, rows] = await Promise.all([
      catalog(ctx.workspaceId),
      db
        .select({
          id: campaigns.id,
          name: campaigns.name,
          metadata: campaigns.metadata,
        })
        .from(campaigns)
        .where(eq(campaigns.workspaceId, ctx.workspaceId)),
    ]);
    return NextResponse.json({
      products,
      campaigns: rows.map((c) => ({
        id: c.id,
        name: c.name,
        affiliate: Boolean(
          (c.metadata as { affiliateUrl?: string } | null)?.affiliateUrl,
        ),
      })),
    });
  });
}
