"use client";

import { useEffect, useState } from "react";

interface AdRadarItem {
  id: string;
  brandName: string;
  hook: string;
  bodyText: string;
  imageUrl: string;
  adFormat: string;
  daysRunning: number | null;
  isLikelyWinner: boolean;
  startDate: string | null;
}

export default function AdRadarPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<AdRadarItem[]>([]);
  const [filterWinners, setFilterWinners] = useState(false);

  useEffect(() => {
    fetchItems();
  }, []);

  const fetchItems = async (winnersOnly = false) => {
    const workspaceId = localStorage.getItem("workspaceId");
    if (!workspaceId) return;
    const url = winnersOnly ? "/api/ad-radar?winners=true" : "/api/ad-radar";
    const res = await fetch(url, { headers: { "x-workspace-id": workspaceId } });
    const data = await res.json();
    setItems(data.items || []);
  };

  const handleCrawl = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const workspaceId = localStorage.getItem("workspaceId");
    if (!workspaceId) return;
    await fetch("/api/ad-radar", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-workspace-id": workspaceId,
      },
      body: JSON.stringify({ searchTerm }),
    });
    setSearchTerm("");
    setLoading(false);
    setTimeout(() => fetchItems(), 3000);
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Ad Radar</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Pull competitor ads from Meta Ad Library. Long-running ads are flagged as likely winners.
        </p>
      </div>

      <form onSubmit={handleCrawl} className="flex gap-4">
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Competitor brand name"
          className="flex-1 rounded-md border border-[var(--input)] bg-[var(--secondary)] px-4 py-2.5 text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
          required
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-md bg-[var(--primary)] px-6 py-2.5 font-medium text-[var(--primary-foreground)] hover:opacity-90 disabled:opacity-50"
        >
          {loading ? "Fetching..." : "Fetch Ads"}
        </button>
      </form>

      <div className="flex gap-4">
        <button
          onClick={() => { setFilterWinners(false); fetchItems(false); }}
          className={`rounded-md px-4 py-2 text-sm font-medium ${
            !filterWinners ? "bg-[var(--accent)] text-[var(--foreground)]" : "text-[var(--muted-foreground)]"
          }`}
        >
          All Ads
        </button>
        <button
          onClick={() => { setFilterWinners(true); fetchItems(true); }}
          className={`rounded-md px-4 py-2 text-sm font-medium ${
            filterWinners ? "bg-[var(--accent)] text-[var(--foreground)]" : "text-[var(--muted-foreground)]"
          }`}
        >
          Likely Winners Only
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <div
            key={item.id}
            className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--card)]"
          >
            {item.imageUrl && (
              <img
                src={item.imageUrl}
                alt={item.brandName}
                className="h-48 w-full object-cover"
              />
            )}
            <div className="p-4">
              <div className="flex items-center justify-between">
                <h3 className="font-medium">{item.brandName}</h3>
                {item.isLikelyWinner && (
                  <span className="rounded-full bg-green-500/20 px-2 py-0.5 text-xs text-green-400">
                    Winner
                  </span>
                )}
              </div>
              {item.hook && (
                <p className="mt-1 text-sm text-[var(--muted-foreground)]">{item.hook}</p>
              )}
              <div className="mt-3 flex items-center gap-3 text-xs text-[var(--muted-foreground)]">
                <span>{item.adFormat}</span>
                {item.daysRunning && <span>{item.daysRunning} days running</span>}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
