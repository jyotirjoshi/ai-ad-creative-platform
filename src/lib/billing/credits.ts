import { db } from "@/lib/db";
import { creditTransactions, users } from "@/lib/db/schema";
import { eq, sql } from "drizzle-orm";

export const CREDIT_COSTS: Record<string, number> = {
  brand_learn: 20,
  ad_radar_crawl: 10,
  audience_research: 15,
  campaign_plan: 5,
  static_ad_variant: 3,
  remix_ad: 5,
  creator_sheet: 10,
  ugc_video: 25,
  meta_launch: 0,
};

export class InsufficientCreditsError extends Error {
  constructor(required: number, available: number) {
    super(`Insufficient credits: need ${required}, have ${available}`);
    this.name = "InsufficientCreditsError";
  }
}

/**
 * Charge credits BEFORE a job starts. Atomic DB transaction.
 * Throws InsufficientCreditsError if user doesn't have enough.
 */
export async function chargeCredits(
  userId: string,
  workspaceId: string,
  action: string,
  referenceId?: string,
): Promise<number> {
  const cost = CREDIT_COSTS[action] ?? 0;
  if (cost === 0) return 0;

  return db.transaction(async (tx) => {
    const [user] = await tx
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) throw new Error("User not found");

    const available = user.monthlyCredits - user.creditsUsed;
    if (available < cost) {
      throw new InsufficientCreditsError(cost, available);
    }

    const newUsed = user.creditsUsed + cost;
    await tx
      .update(users)
      .set({ creditsUsed: newUsed, updatedAt: new Date() })
      .where(eq(users.id, userId));

    await tx.insert(creditTransactions).values({
      userId,
      workspaceId,
      type: "debit",
      amount: cost,
      reason: action,
      referenceId,
      balanceAfter: available - cost,
    });

    return cost;
  });
}

/**
 * Refund credits if a job fails. Atomic DB transaction.
 */
export async function refundCredits(
  userId: string,
  workspaceId: string,
  action: string,
  referenceId?: string,
): Promise<number> {
  const cost = CREDIT_COSTS[action] ?? 0;
  if (cost === 0) return 0;

  return db.transaction(async (tx) => {
    const [user] = await tx
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) throw new Error("User not found");

    const newUsed = Math.max(0, user.creditsUsed - cost);
    await tx
      .update(users)
      .set({ creditsUsed: newUsed, updatedAt: new Date() })
      .where(eq(users.id, userId));

    await tx.insert(creditTransactions).values({
      userId,
      workspaceId,
      type: "credit",
      amount: cost,
      reason: `refund:${action}`,
      referenceId,
      balanceAfter: user.monthlyCredits - newUsed,
    });

    return cost;
  });
}

/**
 * Get remaining credits for a user.
 */
export async function getRemainingCredits(userId: string): Promise<number> {
  const [user] = await db
    .select({
      monthlyCredits: users.monthlyCredits,
      creditsUsed: users.creditsUsed,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!user) return 0;
  return user.monthlyCredits - user.creditsUsed;
}

/**
 * Reset monthly credits for all users (called by cron job).
 */
export async function resetMonthlyCredits(): Promise<void> {
  await db
    .update(users)
    .set({ creditsUsed: 0, updatedAt: new Date() })
    .where(sql`true`); // All users
}
