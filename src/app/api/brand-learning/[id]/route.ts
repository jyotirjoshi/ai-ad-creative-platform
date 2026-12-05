import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { brandProfiles } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { context, HttpError, route } from "@/lib/ai-video/access";
async function ownedBrand(req: Request, id: string) {
  const ctx = await context(req);
  z.string().uuid().parse(id);
  const [profile] = await db.select().from(brandProfiles).where(and(eq(brandProfiles.id, id), eq(brandProfiles.workspaceId, ctx.workspaceId)));
  if (!profile) throw new HttpError(404, "Brand not found");
  return profile;
}
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return route(async () => NextResponse.json({ profile: await ownedBrand(req, (await params).id) }));
}
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return route(async () => {
    const existing = await ownedBrand(req, (await params).id);
    const updates = z.object({
      name: z.string().min(1).max(200).optional(),
      products: z.array(z.object({ name: z.string().min(1).max(200), description: z.string().max(10000), price: z.string().max(100).optional(), imageUrl: z.string().url().optional(), features: z.array(z.string().max(1000)).max(30).optional() })).max(200).optional(),
      valueProps: z.array(z.string()).optional(), toneWords: z.array(z.string()).optional(),
      palette: z.array(z.object({ hex: z.string(), name: z.string(), usage: z.string() })).optional(),
      audience: z.array(z.object({ name: z.string(), demographics: z.string(), interests: z.array(z.string()) })).optional(),
      productImages: z.array(z.string().url()).optional(),
    }).parse(await req.json());
    const [profile] = await db.update(brandProfiles).set({ ...updates, updatedAt: new Date() }).where(eq(brandProfiles.id, existing.id)).returning();
    return NextResponse.json({ profile });
  });
}
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return route(async () => {
    const profile = await ownedBrand(req, (await params).id);
    await db.delete(brandProfiles).where(eq(brandProfiles.id, profile.id));
    return NextResponse.json({ status: "deleted" });
  });
}
