/**
 * Credits, Plans and Workspaces (Feature 15).
 * Every generation has a credit cost, charged in a DB transaction before the job starts.
 * Failed jobs refund credits. Plans set monthly credits, seats, and workspace limits.
 * Stripe handles subscriptions. Auth.js handles login.
 */

import { db } from "@/lib/db";
import { users, workspaces, workspaceMembers } from "@/lib/db/schema";
import { eq, and, count } from "drizzle-orm";
import { getStripe, PLAN_CONFIG, type PlanName } from "./stripe";
import { resetMonthlyCredits } from "./credits";

export const PLAN_LIMITS = {
  free: { monthlyCredits: 100, seatLimit: 1, workspaceLimit: 1 },
  starter: { monthlyCredits: 1000, seatLimit: 3, workspaceLimit: 3 },
  pro: { monthlyCredits: 5000, seatLimit: 10, workspaceLimit: 10 },
  scale: { monthlyCredits: 20000, seatLimit: 50, workspaceLimit: 50 },
} as const;

/**
 * Create a new workspace.
 */
export async function createWorkspace(
  ownerId: string,
  name: string,
): Promise<string> {
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, ownerId))
    .limit(1);

  if (!user) throw new Error("User not found");

  // Check workspace limit
  const userWorkspaces = await db
    .select({ count: count() })
    .from(workspaces)
    .where(eq(workspaces.ownerId, ownerId));

  const limit = PLAN_LIMITS[user.plan as PlanName]?.workspaceLimit ?? 1;
  if (userWorkspaces[0].count >= limit) {
    throw new Error(`Workspace limit reached for ${user.plan} plan`);
  }

  const [workspace] = await db
    .insert(workspaces)
    .values({ name, ownerId })
    .returning();

  // Add owner as a member
  await db.insert(workspaceMembers).values({
    workspaceId: workspace.id,
    userId: ownerId,
    role: "owner",
  });

  return workspace.id;
}

/**
 * Invite a user to a workspace.
 */
export async function inviteToWorkspace(
  workspaceId: string,
  email: string,
  role: string = "member",
): Promise<void> {
  const [workspace] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);

  if (!workspace) throw new Error("Workspace not found");

  // Check seat limit
  const memberCount = await db
    .select({ count: count() })
    .from(workspaceMembers)
    .where(eq(workspaceMembers.workspaceId, workspaceId));

  const owner = await db
    .select()
    .from(users)
    .where(eq(users.id, workspace.ownerId))
    .limit(1);

  const plan = (owner[0]?.plan ?? "free") as PlanName;
  const limit = PLAN_LIMITS[plan]?.seatLimit ?? 1;
  if (memberCount[0].count >= limit) {
    throw new Error(`Seat limit reached for ${plan} plan`);
  }

  // Find user by email
  const [invitee] = await db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (!invitee) {
    throw new Error("User not found. Ask them to sign up first.");
  }

  await db.insert(workspaceMembers).values({
    workspaceId,
    userId: invitee.id,
    role,
  });
}

/**
 * Upgrade a user's plan via Stripe checkout.
 */
export async function upgradePlan(
  userId: string,
  workspaceId: string,
  newPlan: PlanName,
): Promise<string | null> {
  const config = PLAN_CONFIG[newPlan];
  if (!config.priceId) {
    throw new Error(`${newPlan} plan has no price configured`);
  }

  const [workspace] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);

  const stripe = getStripe();
  const session = await stripe.checkout.sessions.create({
    customer: workspace?.stripeCustomerId || undefined,
    mode: "subscription",
    line_items: [{ price: config.priceId, quantity: 1 }],
    success_url: `${process.env.AUTH_URL}/dashboard/billing?success=true`,
    cancel_url: `${process.env.AUTH_URL}/dashboard/billing?canceled=true`,
    metadata: { userId, workspaceId, plan: newPlan },
  });

  return session.url;
}

/**
 * Handle Stripe webhook for subscription events.
 */
export async function handleStripeSubscription(
  event: { type: string; data: { object: Record<string, unknown> } },
): Promise<void> {
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as {
        customer: string;
        subscription: string;
        metadata: { userId: string; workspaceId: string; plan: PlanName };
      };
      const { workspaceId, plan } = session.metadata;

      await db
        .update(workspaces)
        .set({
          stripeCustomerId: session.customer as string,
          stripeSubscriptionId: session.subscription as string,
        })
        .where(eq(workspaces.id, workspaceId));

      // Update user plan
      await db
        .update(users)
        .set({
          plan,
          monthlyCredits: PLAN_LIMITS[plan].monthlyCredits,
        })
        .where(eq(users.id, session.metadata.userId));

      break;
    }

    case "invoice.paid": {
      // Reset monthly credits when invoice is paid
      await resetMonthlyCredits();
      break;
    }

    case "customer.subscription.deleted": {
      const subscription = event.data.object as { metadata: { userId: string } };
      const userId = subscription.metadata.userId;
      await db
        .update(users)
        .set({ plan: "free", monthlyCredits: PLAN_LIMITS.free.monthlyCredits })
        .where(eq(users.id, userId));
      break;
    }
  }
}

/**
 * Get workspace usage stats.
 */
export async function getWorkspaceUsage(workspaceId: string) {
  const [workspace] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);

  if (!workspace) throw new Error("Workspace not found");

  const members = await db
    .select()
    .from(workspaceMembers)
    .where(eq(workspaceMembers.workspaceId, workspaceId));

  const owner = await db
    .select()
    .from(users)
    .where(eq(users.id, workspace.ownerId))
    .limit(1);

  const plan = (owner[0]?.plan ?? "free") as PlanName;
  const limits = PLAN_LIMITS[plan];

  return {
    plan,
    limits,
    memberCount: members.length,
    seatLimit: limits.seatLimit,
    credits: {
      monthly: owner[0]?.monthlyCredits ?? 0,
      used: owner[0]?.creditsUsed ?? 0,
      remaining: (owner[0]?.monthlyCredits ?? 0) - (owner[0]?.creditsUsed ?? 0),
    },
  };
}
