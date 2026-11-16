import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/config";
import { db } from "@/lib/db";
import { formatTemplates } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const workspaceId = req.headers.get("x-workspace-id");

  // Get built-in + workspace templates
  const templates = await db
    .select()
    .from(formatTemplates);

  return NextResponse.json({ formats: templates });
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const workspaceId = req.headers.get("x-workspace-id");
  if (!workspaceId) {
    return NextResponse.json({ error: "Workspace required" }, { status: 400 });
  }

  const { key, name, description, promptRecipe, layout, fields } = await req.json();

  const [template] = await db
    .insert(formatTemplates)
    .values({
      workspaceId,
      key,
      name,
      description,
      promptRecipe,
      layout,
      fields,
      isBuiltin: false,
    })
    .returning();

  return NextResponse.json({ template });
}
