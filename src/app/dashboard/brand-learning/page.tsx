"use client";

import { useEffect, useState } from "react";

interface BrandProfile {
  id: string;
  name: string;
  url: string;
  status: string;
  products: Array<{ name: string; description: string }>;
  valueProps: string[];
  toneWords: string[];
  palette: Array<{ hex: string; name: string }>;
  audience: Array<{ name: string; demographics: string }>;
  productImages: string[];
}

export default function BrandLearningPage() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [profiles, setProfiles] = useState<BrandProfile[]>([]);

  useEffect(() => {
    fetchProfiles();
  }, []);

  const fetchProfiles = async () => {
    const workspaceId = localStorage.getItem("workspaceId");
    if (!workspaceId) return;
    const res = await fetch("/api/brand-learning", {
      headers: { "x-workspace-id": workspaceId },
    });
    const data = await res.json();
    setProfiles(data.profiles || []);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const workspaceId = localStorage.getItem("workspaceId");
    if (!workspaceId) {
      alert("No workspace selected");
      setLoading(false);
      return;
    }
    await fetch("/api/brand-learning", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-workspace-id": workspaceId,
      },
      body: JSON.stringify({ url }),
    });
    setUrl("");
    setLoading(false);
    // Poll for updates
    setTimeout(fetchProfiles, 3000);
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Brand Learning</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Paste your website URL. We crawl it and build a brand profile with products,
          value props, tone, colors, and audience.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex gap-4">
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://yourbrand.com"
          className="flex-1 rounded-md border border-[var(--input)] bg-[var(--secondary)] px-4 py-2.5 text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
          required
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-md bg-[var(--primary)] px-6 py-2.5 font-medium text-[var(--primary-foreground)] hover:opacity-90 disabled:opacity-50"
        >
          {loading ? "Crawling..." : "Analyze Brand"}
        </button>
      </form>

      <div className="space-y-6">
        {profiles.map((profile) => (
          <div
            key={profile.id}
            className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">{profile.name}</h2>
              <span
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  profile.status === "complete"
                    ? "bg-green-500/20 text-green-400"
                    : profile.status === "failed"
                      ? "bg-red-500/20 text-red-400"
                      : "bg-yellow-500/20 text-yellow-400"
                }`}
              >
                {profile.status}
              </span>
            </div>
            <p className="mt-1 text-sm text-[var(--muted-foreground)]">{profile.url}</p>

            {profile.status === "complete" && (
              <div className="mt-4 space-y-4">
                {/* Products */}
                {profile.products?.length > 0 && (
                  <div>
                    <h3 className="text-sm font-medium text-[var(--muted-foreground)]">Products</h3>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {profile.products.map((p, i) => (
                        <div key={i} className="rounded-md bg-[var(--secondary)] p-3">
                          <p className="font-medium">{p.name}</p>
                          <p className="text-sm text-[var(--muted-foreground)]">{p.description}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Value Props */}
                {profile.valueProps?.length > 0 && (
                  <div>
                    <h3 className="text-sm font-medium text-[var(--muted-foreground)]">Value Props</h3>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {profile.valueProps.map((vp, i) => (
                        <span key={i} className="rounded-full bg-[var(--secondary)] px-3 py-1 text-sm">
                          {vp}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Tone Words */}
                {profile.toneWords?.length > 0 && (
                  <div>
                    <h3 className="text-sm font-medium text-[var(--muted-foreground)]">Tone</h3>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {profile.toneWords.map((tw, i) => (
                        <span key={i} className="rounded-full bg-[var(--accent)] px-3 py-1 text-sm">
                          {tw}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Palette */}
                {profile.palette?.length > 0 && (
                  <div>
                    <h3 className="text-sm font-medium text-[var(--muted-foreground)]">Color Palette</h3>
                    <div className="mt-2 flex gap-3">
                      {profile.palette.map((c, i) => (
                        <div key={i} className="text-center">
                          <div
                            className="h-16 w-16 rounded-md border border-[var(--border)]"
                            style={{ backgroundColor: c.hex }}
                          />
                          <p className="mt-1 text-xs text-[var(--muted-foreground)]">{c.name}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Product Images */}
                {profile.productImages?.length > 0 && (
                  <div>
                    <h3 className="text-sm font-medium text-[var(--muted-foreground)]">Product Images (background removed)</h3>
                    <div className="mt-2 flex flex-wrap gap-3">
                      {profile.productImages.map((img, i) => (
                        <img
                          key={i}
                          src={img}
                          alt={`Product ${i}`}
                          className="h-24 w-24 rounded-md border border-[var(--border)] object-contain"
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
