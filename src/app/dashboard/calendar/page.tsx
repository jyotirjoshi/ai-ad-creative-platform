"use client";

import { useEffect, useState } from "react";

interface CalendarEvent {
  event: {
    id: string;
    scheduledAt: string;
    platform: string;
    status: string;
  };
  asset: {
    id: string;
    imageUrl: string;
    videoUrl: string;
    headline: string;
  } | null;
}

export default function CalendarPage() {
  const [events, setEvents] = useState<CalendarEvent[]>([]);

  useEffect(() => {
    fetchEvents();
  }, []);

  const fetchEvents = async () => {
    const workspaceId = localStorage.getItem("workspaceId");
    if (!workspaceId) return;
    const res = await fetch("/api/calendar", { headers: { "x-workspace-id": workspaceId } });
    const data = await res.json();
    setEvents(data.events || []);
  };

  const handleAutoFill = async () => {
    const workspaceId = localStorage.getItem("workspaceId");
    if (!workspaceId) return;
    await fetch("/api/calendar", {
      method: "PUT",
      headers: { "Content-Type": "application/json", "x-workspace-id": workspaceId },
      body: JSON.stringify({ action: "auto-fill" }),
    });
    fetchEvents();
  };

  // Group by day
  const grouped = events.reduce((acc, e) => {
    const day = new Date(e.event.scheduledAt).toDateString();
    if (!acc[day]) acc[day] = [];
    acc[day].push(e);
    return acc;
  }, {} as Record<string, CalendarEvent[]>);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Content Calendar</h1>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Approved assets go onto the calendar. Scheduled to TikTok, Instagram, and YouTube Shorts via Postiz.
          </p>
        </div>
        <button onClick={handleAutoFill} className="rounded-md bg-[var(--primary)] px-4 py-2 text-sm font-medium text-[var(--primary-foreground)]">
          Auto-fill Empty Slots
        </button>
      </div>

      <div className="space-y-4">
        {Object.entries(grouped).map(([day, dayEvents]) => (
          <div key={day}>
            <h3 className="mb-2 text-sm font-medium text-[var(--muted-foreground)]">{day}</h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {dayEvents.map((e) => (
                <div key={e.event.id} className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--primary)]">{e.event.platform}</span>
                    <span className="text-xs text-[var(--muted-foreground)]">
                      {new Date(e.event.scheduledAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                  {e.asset?.imageUrl && (
                    <img src={e.asset.imageUrl} alt="" className="mt-2 h-24 w-full rounded object-cover" />
                  )}
                  {e.asset?.headline && (
                    <p className="mt-2 text-sm">{e.asset.headline}</p>
                  )}
                  <p className="mt-1 text-xs text-[var(--muted-foreground)]">{e.event.status}</p>
                </div>
              ))}
            </div>
          </div>
        ))}
        {events.length === 0 && (
          <div className="flex h-48 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--card)]">
            <p className="text-[var(--muted-foreground)]">No scheduled posts yet</p>
          </div>
        )}
      </div>
    </div>
  );
}
