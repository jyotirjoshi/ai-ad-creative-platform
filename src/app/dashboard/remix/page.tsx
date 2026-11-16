"use client";

import { useState } from "react";

export default function RemixPage() {
  const [sourceUrl, setSourceUrl] = useState("");
  const [brandProfileId, setBrandProfileId] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const workspaceId = localStorage.getItem("workspaceId");
    if (!workspaceId) return;
    await fetch("/api/remix", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-workspace-id": workspaceId,
      },
      body: JSON.stringify({ sourceImageUrl: sourceUrl, brandProfileId }),
    });
    setLoading(false);
    setSourceUrl("");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Remix Anything</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Pick an ad from Radar, paste a link, or upload a file. A vision model describes the layout,
          hook, and style. Qwen-Image-Edit rebuilds it for your brand. Copies the idea and structure,
          not the competitor&apos;s branding or exact text.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-[var(--border)] bg-[var(--card)] p-6">
        <div>
          <label className="text-sm font-medium">Source Image URL</label>
          <input
            type="url"
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            placeholder="https://competitor-ad-url.com/image.png"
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
        <button
          type="submit"
          disabled={loading}
          className="rounded-md bg-[var(--primary)] px-6 py-2.5 font-medium text-[var(--primary-foreground)] hover:opacity-90 disabled:opacity-50"
        >
          {loading ? "Remixing..." : "Remix Ad (5 credits)"}
        </button>
      </form>
    </div>
  );
}
