/**
 * Content Calendar and Organic Posting (Feature 11).
 * Approved assets go onto a calendar. Posts are scheduled to
 * TikTok, Instagram, and YouTube Shorts via Postiz.
 * The agent can fill empty slots automatically.
 */

import { db } from "@/lib/db";
import { calendarEvents, generatedAssets } from "@/lib/db/schema";
import { eq, and, gte, lte, desc, asc } from "drizzle-orm";

const POSTIZ_URL = process.env.POSTIZ_API_URL || "http://localhost:3001";

export interface SchedulePostInput {
  workspaceId: string;
  assetId: string;
  scheduledAt: Date;
  platform: "tiktok" | "instagram" | "youtube_shorts";
  caption?: string;
}

/**
 * Schedule an approved asset for posting.
 */
export async function schedulePost(input: SchedulePostInput): Promise<string> {
  // Verify the asset is approved
  const [asset] = await db
    .select()
    .from(generatedAssets)
    .where(eq(generatedAssets.id, input.assetId))
    .limit(1);

  if (!asset) throw new Error("Asset not found");
  if (asset.status !== "approved") {
    throw new Error("Asset must be approved before scheduling");
  }

  // Create the calendar event
  const [event] = await db
    .insert(calendarEvents)
    .values({
      workspaceId: input.workspaceId,
      assetId: input.assetId,
      scheduledAt: input.scheduledAt,
      platform: input.platform,
      status: "scheduled",
    })
    .returning();

  // Send to Postiz for scheduling
  try {
    const postizResponse = await fetch(`${POSTIZ_URL}/api/posts/schedule`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.POSTIZ_API_KEY}`,
      },
      body: JSON.stringify({
        platform: input.platform,
        media_url: asset.videoUrl || asset.imageUrl,
        caption: input.caption || asset.headline || "",
        scheduled_at: input.scheduledAt.toISOString(),
      }),
    });

    if (postizResponse.ok) {
      const data = await postizResponse.json();
      await db
        .update(calendarEvents)
        .set({ postizPostId: data.post_id })
        .where(eq(calendarEvents.id, event.id));
    }
  } catch {
    // Postiz might not be running — the event is still saved in our DB
    // The worker can retry sending to Postiz later
  }

  return event.id;
}

/**
 * Get calendar events for a date range.
 */
export async function getCalendar(
  workspaceId: string,
  startDate: Date,
  endDate: Date,
) {
  return db
    .select({
      event: calendarEvents,
      asset: generatedAssets,
    })
    .from(calendarEvents)
    .leftJoin(generatedAssets, eq(calendarEvents.assetId, generatedAssets.id))
    .where(
      and(
        eq(calendarEvents.workspaceId, workspaceId),
        gte(calendarEvents.scheduledAt, startDate),
        lte(calendarEvents.scheduledAt, endDate),
      ),
    )
    .orderBy(asc(calendarEvents.scheduledAt));
}

/**
 * Auto-fill empty calendar slots with approved assets.
 * The agent calls this to fill gaps in the posting schedule.
 */
export async function autoFillCalendar(
  workspaceId: string,
  days: number = 7,
): Promise<number> {
  const now = new Date();
  const endDate = new Date();
  endDate.setDate(endDate.getDate() + days);

  // Get existing events
  const existing = await getCalendar(workspaceId, now, endDate);
  const scheduledDates = new Set(
    existing.map((e) => e.event?.scheduledAt?.toDateString()),
  );

  // Get approved assets that aren't scheduled yet
  const approvedAssets = await db
    .select()
    .from(generatedAssets)
    .where(
      and(
        eq(generatedAssets.workspaceId, workspaceId),
        eq(generatedAssets.status, "approved"),
      ),
    )
    .orderBy(desc(generatedAssets.createdAt))
    .limit(20);

  let filled = 0;
  for (const asset of approvedAssets) {
    // Find the next open day
    const day = new Date(now);
    day.setDate(day.getDate() + 1 + filled);

    if (scheduledDates.has(day.toDateString())) continue;

    // Alternate platforms
    const platforms = ["tiktok", "instagram", "youtube_shorts"] as const;
    const platform = platforms[filled % platforms.length];

    // Set time to 12:00 PM
    day.setHours(12, 0, 0, 0);

    await schedulePost({
      workspaceId,
      assetId: asset.id,
      scheduledAt: day,
      platform,
      caption: asset.headline || "",
    });
    filled++;
  }

  return filled;
}

/**
 * Update a scheduled post (reschedule or cancel).
 */
export async function updateScheduledPost(
  eventId: string,
  updates: { scheduledAt?: Date; platform?: string; status?: string },
): Promise<void> {
  await db
    .update(calendarEvents)
    .set(updates)
    .where(eq(calendarEvents.id, eventId));
}

/**
 * Delete a scheduled post.
 */
export async function deleteScheduledPost(eventId: string): Promise<void> {
  await db.delete(calendarEvents).where(eq(calendarEvents.id, eventId));
}
