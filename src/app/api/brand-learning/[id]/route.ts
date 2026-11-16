import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/config";
import { getBrandProfile, updateBrandProfile } from "@/lib/brand-learning/extractor";
import { db } from "@/lib/db";
import { brandProfiles } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const profile = await getBrandProfile(params.id);
  if (!profile) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({ profile });
}

/**
 * Edit a brand profile (Feature 1 — user can edit the profile).
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const updates = await req.json();
  const allowedFields = [
    "name", "products", "valueProps", "toneWords", "palette",
    "audience", "productImages",
  ];

  const filtered: Record<string, unknown> = {};
  for (const key of allowedFields) {
    if (key in updates) {
      filtered[key] = updates[key];
    }
  }

  await updateBrandProfile(params.id, filtered);

  const profile = await getBrandProfile(params.id);
  return NextResponse.json({ profile });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await db.delete(brandProfiles).where(eq(brandProfiles.id, params.id));
  return NextResponse.json({ status: "deleted" });
}
