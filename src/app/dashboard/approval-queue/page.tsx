"use client";

import { useEffect, useState, useCallback } from "react";

interface QueueItem {
  queueItem: { id: string };
  asset: {
    id: string;
    type: string;
    formatKey: string;
    headline: string;
    bodyCopy: string;
    imageUrl: string;
    videoUrl: string;
    script: string;
  };
}

export default function ApprovalQueuePage() {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);

  const fetchItems = useCallback(async () => {
    const workspaceId = localStorage.getItem("workspaceId");
    if (!workspaceId) return;
    const res = await fetch("/api/approval-queue", {
      headers: { "x-workspace-id": workspaceId },
    });
    const data = await res.json();
    setItems(data.items || []);
  }, []);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const decide = async (decision: "approved" | "rejected" | "more_like_this", reason?: string) => {
    const workspaceId = localStorage.getItem("workspaceId");
    if (!workspaceId) return;
    const item = items[currentIndex];
    if (!item) return;
    await fetch("/api/approval-queue", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-workspace-id": workspaceId,
      },
      body: JSON.stringify({
        queueItemId: item.queueItem.id,
        assetId: item.asset.id,
        decision,
        reason,
      }),
    });
    setCurrentIndex((i) => i + 1);
  };

  const current = items[currentIndex];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Approval Queue</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Swipe through generated assets. Approve, reject, or request more like this.
          Rejections become learnings so the agent improves.
        </p>
      </div>

      {!current && (
        <div className="flex h-96 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--card)]">
          <p className="text-[var(--muted-foreground)]">No items in the queue</p>
        </div>
      )}

      {current && (
        <div className="mx-auto max-w-2xl">
          <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)]">
            {current.asset.imageUrl && (
              <img
                src={current.asset.imageUrl}
                alt={current.asset.headline || "Ad"}
                className="max-h-[500px] w-full object-contain bg-black"
              />
            )}
            {current.asset.videoUrl && (
              <video src={current.asset.videoUrl} controls className="w-full" />
            )}
            <div className="p-4">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-xs">
                  {current.asset.formatKey || current.asset.type}
                </span>
              </div>
              {current.asset.headline && (
                <h3 className="mt-2 font-bold">{current.asset.headline}</h3>
              )}
              {current.asset.bodyCopy && (
                <p className="mt-1 text-sm text-[var(--muted-foreground)]">{current.asset.bodyCopy}</p>
              )}
              {current.asset.script && (
                <details className="mt-2">
                  <summary className="text-sm text-[var(--muted-foreground)]">Script</summary>
                  <p className="mt-1 text-sm whitespace-pre-wrap text-[var(--muted-foreground)]">{current.asset.script}</p>
                </details>
              )}
            </div>
          </div>

          <div className="mt-4 flex items-center justify-center gap-4">
            <button
              onClick={() => decide("rejected")}
              className="flex h-16 w-16 items-center justify-center rounded-full bg-red-500/20 text-2xl text-red-400 hover:bg-red-500/30"
            >
              ✕
            </button>
            <button
              onClick={() => decide("more_like_this")}
              className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-500/20 text-xl text-blue-400 hover:bg-blue-500/30"
            >
              +
            </button>
            <button
              onClick={() => decide("approved")}
              className="flex h-16 w-16 items-center justify-center rounded-full bg-green-500/20 text-2xl text-green-400 hover:bg-green-500/30"
            >
              ✓
            </button>
          </div>
          <p className="mt-2 text-center text-xs text-[var(--muted-foreground)]">
            Reject (✕) · More like this (+) · Approve (✓)
          </p>
        </div>
      )}
    </div>
  );
}
