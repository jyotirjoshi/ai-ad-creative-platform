"use client";

import { useState } from "react";

export default function MetaLaunchPage() {
  const [campaignId, setCampaignId] = useState("");
  const [budget, setBudget] = useState("50");
  const [loading, setLoading] = useState(false);

  const handleLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirm(`Launch campaign with $${budget}/day budget? This will create live Meta ads.`)) return;
    setLoading(true);
    const workspaceId = localStorage.getItem("workspaceId");
    if (!workspaceId) return;
    await fetch("/api/meta-launch", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-workspace-id": workspaceId,
      },
      body: JSON.stringify({ campaignId, budgetDaily: parseFloat(budget) }),
    });
    setLoading(false);
    setCampaignId("");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Bulk Meta Launch</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Pick a batch of approved ads, set a budget, and click launch. Creates campaign,
          ad sets, and ads through the Meta Marketing API. Records IDs so results can be matched.
        </p>
      </div>

      <form onSubmit={handleLaunch} className="space-y-4 rounded-lg border border-[var(--border)] bg-[var(--card)] p-6">
        <div>
          <label className="text-sm font-medium">Campaign ID</label>
          <input
            type="text"
            value={campaignId}
            onChange={(e) => setCampaignId(e.target.value)}
            placeholder="From Campaign Planner"
            className="mt-1 w-full rounded-md border border-[var(--input)] bg-[var(--secondary)] px-4 py-2 text-[var(--foreground)]"
            required
          />
        </div>
        <div>
          <label className="text-sm font-medium">Daily Budget ($)</label>
          <input
            type="number"
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            min="5"
            step="5"
            className="mt-1 w-full rounded-md border border-[var(--input)] bg-[var(--secondary)] px-4 py-2 text-[var(--foreground)]"
            required
          />
        </div>
        <div className="rounded-md bg-yellow-500/10 p-3 text-sm text-yellow-400">
          ⚠️ This launches real ads with real budget. Make sure you have the right campaign and budget.
        </div>
        <button
          type="submit"
          disabled={loading}
          className="rounded-md bg-[var(--primary)] px-6 py-2.5 font-medium text-[var(--primary-foreground)] hover:opacity-90 disabled:opacity-50"
        >
          {loading ? "Launching..." : "Launch on Meta"}
        </button>
      </form>
    </div>
  );
}
