import { db } from "@/lib/db";
import { aiVideoUsage } from "@/lib/db/schema";
import { lt, sql } from "drizzle-orm";
import { HttpError } from "./access";

// Atomic PostgreSQL counters, shared by all serverless instances; rejected/failed calls still consume a slot.
export async function rateLimit(
  userId: string,
  action: string,
  limit: number,
  windowMs: number,
) {
  const bucket = Math.floor(Date.now() / windowMs);
  const [row] = await db
    .insert(aiVideoUsage)
    .values({
      key: `${userId}:${action}:${bucket}`,
      expiresAt: new Date((bucket + 2) * windowMs),
    })
    .onConflictDoUpdate({
      target: aiVideoUsage.key,
      set: { count: sql`${aiVideoUsage.count} + 1` },
      setWhere: lt(aiVideoUsage.count, limit),
    })
    .returning();
  if (!row)
    throw new HttpError(429, "Usage limit reached. Please try again later.");
}
