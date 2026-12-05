import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { campaigns, campaignConcepts } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { context, HttpError, route } from "@/lib/ai-video/access";
async function ownedCampaign(req: Request, id: string) {
  const ctx = await context(req);
  z.string().uuid().parse(id);
  const [campaign] = await db.select().from(campaigns).where(and(eq(campaigns.id, id), eq(campaigns.workspaceId, ctx.workspaceId)));
  if (!campaign) throw new HttpError(404, "Campaign not found");
  return campaign;
}
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return route(async () => {
    const campaign = await ownedCampaign(req, (await params).id);
    const concepts = await db.select().from(campaignConcepts).where(eq(campaignConcepts.campaignId, campaign.id));
    return NextResponse.json({ campaign, concepts });
  });
}
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return route(async () => {
    const campaign = await ownedCampaign(req, (await params).id);
    const updates = z.object({ name: z.string().trim().min(1).max(200).optional(), affiliateUrl: z.string().url().startsWith("https://").nullable().optional() }).strict().parse(await req.json());
    await db.update(campaigns).set({
      ...(updates.name ? { name: updates.name } : {}),
      ...(updates.affiliateUrl !== undefined ? { metadata: { ...(campaign.metadata as Record<string, unknown> || {}), affiliateUrl: updates.affiliateUrl } } : {}),
      updatedAt: new Date(),
    }).where(eq(campaigns.id, campaign.id));
    return NextResponse.json({ status: "updated" });
  });
}
