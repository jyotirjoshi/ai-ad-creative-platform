import { NextRequest, NextResponse } from "next/server";
import { verifyWorkerRequest, unauthorized } from "../_verify";
import { fetchAdLibraryAds, storeAdRadarItems } from "@/lib/meta/ad-library";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const { valid, body } = await verifyWorkerRequest(req);
  if (!valid) return unauthorized();

  const { workspaceId, searchTerm } = body as {
    workspaceId: string;
    searchTerm: string;
  };

  const { ads } = await fetchAdLibraryAds({ searchTerm, limit: 50 });
  const stored = await storeAdRadarItems(workspaceId, ads);
  return NextResponse.json({ ok: true, stored });
}
