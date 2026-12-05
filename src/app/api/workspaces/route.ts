import { pilotEnabled, pilotAuthorized, pilotIdentity } from "@/lib/ai-video/pilot";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/config";
import { createWorkspace } from "@/lib/billing/plans";
import { db } from "@/lib/db";
import { workspaces, workspaceMembers } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

/**
 * GET /api/workspaces — list workspaces for the current user.
 */
export async function GET(req: NextRequest) {
  if (pilotEnabled()) {
    if (!(await pilotAuthorized(req.headers))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const identity = pilotIdentity()!;
    const rows = await db.select().from(workspaces).where(eq(workspaces.id, identity.workspaceId));
    return NextResponse.json({ workspaces: rows.filter(w => w.ownerId === identity.userId), pilot: true });
  }
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const owned = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.ownerId, session.user.id));

  const memberOf = await db
    .select({
      workspace: workspaces,
    })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
    .where(eq(workspaceMembers.userId, session.user.id));

  // Merge and deduplicate
  const seen = new Set<string>();
  const all = [...owned, ...memberOf.map((m) => m.workspace)].filter((w) => {
    if (seen.has(w.id)) return false;
    seen.add(w.id);
    return true;
  });

  return NextResponse.json({ workspaces: all });
}

/**
 * POST /api/workspaces — create a new workspace.
 */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { name } = await req.json();
  if (!name) {
    return NextResponse.json({ error: "Name required" }, { status: 400 });
  }

  try {
    const workspaceId = await createWorkspace(session.user.id, name);
    return NextResponse.json({ workspaceId });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create workspace" },
      { status: 400 },
    );
  }
}
