import { pilotEnabled, pilotAuthorized, pilotIdentity } from "./pilot";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/config";
import { db } from "@/lib/db";
import {
  brandProfiles,
  campaigns,
  workspaces,
  workspaceMembers,
  videoGenerations,
} from "@/lib/db/schema";
import { and, eq, or } from "drizzle-orm";
import { z } from "zod";
import { findOwnedGeneration } from "./ownership";
import { productKey, safeAssetUrl } from "./security";
import type { ProductSnapshot } from "./contracts";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function context(req: Request) {
  if (pilotEnabled()) {
    if (!(await pilotAuthorized(req.headers))) throw new HttpError(401, "Private pilot access required");
    const identity = pilotIdentity()!;
    const requested = req.headers.get("x-workspace-id");
    if (requested && requested !== identity.workspaceId) throw new HttpError(403, "Workspace access denied");
    const [workspace] = await db.select({ id: workspaces.id }).from(workspaces).where(and(eq(workspaces.id, identity.workspaceId), eq(workspaces.ownerId, identity.userId))).limit(1);
    if (!workspace) throw new HttpError(503, "Pilot workspace has not been initialized");
    return identity;
  }
  const session = await auth();
  if (!session?.user?.id) throw new HttpError(401, "Sign in to continue");
  const parsed = z.string().uuid().safeParse(req.headers.get("x-workspace-id"));
  if (!parsed.success) throw new HttpError(400, "Select a workspace");
  const workspaceId = parsed.data;
  const [workspace] = await db
    .select({ id: workspaces.id })
    .from(workspaces)
    .leftJoin(
      workspaceMembers,
      and(
        eq(workspaceMembers.workspaceId, workspaces.id),
        eq(workspaceMembers.userId, session.user.id),
      ),
    )
    .where(
      and(
        eq(workspaces.id, workspaceId),
        or(
          eq(workspaces.ownerId, session.user.id),
          eq(workspaceMembers.userId, session.user.id),
        ),
      ),
    )
    .limit(1);
  if (!workspace) throw new HttpError(403, "Workspace access denied");
  return { userId: session.user.id, workspaceId };
}
export async function catalog(workspaceId: string): Promise<ProductSnapshot[]> {
  const brands = await db
    .select()
    .from(brandProfiles)
    .where(eq(brandProfiles.workspaceId, workspaceId));
  return brands.flatMap((brand) =>
    (brand.products || []).map((product) => ({
      id: productKey(brand.id, product),
      brandProfileId: brand.id,
      brandName: brand.name,
      name: product.name,
      description: product.description,
      imageUrl: product.imageUrl || "",
      price: product.price,
      features: product.features || [],
      logoUrl: brand.logoUrl || undefined,
      brandColor:
        brand.palette?.find((c) => /^#[a-f0-9]{6}$/i.test(c.hex))?.hex ||
        "#6366f1",
    })),
  );
}
export async function ownedProduct(workspaceId: string, id: string) {
  const product = (await catalog(workspaceId)).find((p) => p.id === id);
  if (!product)
    throw new HttpError(
      404,
      "Product not found in this workspace. Refresh the catalog.",
    );
  return product;
}
export async function ownedVideo(
  id: string,
  ctx: Awaited<ReturnType<typeof context>>,
) {
  if (!z.string().uuid().safeParse(id).success)
    throw new HttpError(400, "Invalid video ID");
  const video = await findOwnedGeneration(db, id, ctx.userId, ctx.workspaceId);
  if (!video) throw new HttpError(404, "Video not found");
  return video;
}
export async function campaignAssociation(
  workspaceId: string,
  id?: string | null,
) {
  if (!id) return { campaignId: null, affiliateUrl: null };
  const [campaign] = await db
    .select()
    .from(campaigns)
    .where(and(eq(campaigns.id, id), eq(campaigns.workspaceId, workspaceId)));
  if (!campaign)
    throw new HttpError(404, "Campaign not found in this workspace");
  const metadata = campaign.metadata as { affiliateUrl?: string } | null;
  let affiliateUrl: string | null = null;
  if (metadata?.affiliateUrl) {
    try {
      affiliateUrl = safeAssetUrl(metadata.affiliateUrl);
    } catch {
      throw new HttpError(400, "Campaign affiliate URL must use HTTPS");
    }
  }
  return { campaignId: campaign.id, affiliateUrl };
}
export async function route(handler: () => Promise<Response>) {
  try {
    return await handler();
  } catch (error) {
    if (error instanceof HttpError)
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    if (error instanceof z.ZodError || error instanceof SyntaxError)
      return NextResponse.json(
        {
          error: "Invalid request",
          details:
            error instanceof z.ZodError
              ? error.issues.map((i) => `${i.path.join(".")}: ${i.message}`)
              : undefined,
        },
        { status: 400 },
      );
    console.error(
      "AI video request failed",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      { error: "The request could not be completed. Please try again." },
      { status: 503 },
    );
  }
}
