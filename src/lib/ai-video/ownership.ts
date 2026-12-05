import { and, eq } from "drizzle-orm";
import type { DB } from "@/lib/db";
import { videoGenerations } from "@/lib/db/schema";
export async function findOwnedGeneration(
  database: DB,
  id: string,
  userId: string,
  workspaceId: string,
) {
  const [video] = await database
    .select()
    .from(videoGenerations)
    .where(
      and(
        eq(videoGenerations.id, id),
        eq(videoGenerations.userId, userId),
        eq(videoGenerations.workspaceId, workspaceId),
      ),
    );
  return video;
}
