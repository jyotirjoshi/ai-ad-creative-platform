"use client";

import { useState } from "react";

export default function StaticAdsPage() {
  const [conceptId, setConceptId] = useState("");
  const [brandProfileId, setBrandProfileId] = useState("");
  const [variants, setVariants] = useState("3");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const workspaceId = localStorage.getItem("workspaceId");
    if (!workspaceId) return;
    await fetch("/api/static-ad", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-workspace-id": workspaceId,
      },
      body: JSON.stringify({ conceptId, brandProfileId, variantCount: parseInt(variants) }),
    });
    setLoading(false);
    setConceptId("");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Static Ad Generator</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          For each concept, Claude writes headline and layout copy. Qwen-Image renders the ad
          with the product cut-out and text rendered inside the image. Multiple variants per concept.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-[var(--border)] bg-[var(--card)] p-6">
        <div>
          <label className="text-sm font-medium">Concept ID</label>
          <input
            type="text"
            value={conceptId}
            onChange={(e) => setConceptId(e.target.value)}
            placeholder="From Campaign Planner"
            className="mt-1 w-full rounded-md border border-[var(--input)] bg-[var(--secondary)] px-4 py-2 text-[var(--foreground)]"
            required
          />
        </div>
        <div>
          <label className="text-sm font-medium">Brand Profile ID</label>
          <input
            type="text"
            value={brandProfileId}
            onChange={(e) => setBrandProfileId(e.target.value)}
            placeholder="From Brand Learning"
            className="mt-1 w-full rounded-md border border-[var(--input)] bg-[var(--secondary)] px-4 py-2 text-[var(--foreground)]"
            required
          />
        </div>
        <div>
          <label className="text-sm font-medium">Number of Variants</label>
          <input
            type="number"
            value={variants}
            onChange={(e) => setVariants(e.target.value)}
            min="1"
            max="10"
            className="mt-1 w-full rounded-md border border-[var(--input)] bg-[var(--secondary)] px-4 py-2 text-[var(--foreground)]"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="rounded-md bg-[var(--primary)] px-6 py-2.5 font-medium text-[var(--primary-foreground)] hover:opacity-90 disabled:opacity-50"
        >
          {loading ? "Generating..." : "Generate Ads (3 credits/variant)"}
        </button>
      </form>
    </div>
  );
}
