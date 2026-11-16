"use client";

import { useEffect, useState } from "react";

interface Persona {
  id: string;
  name: string;
  description: string;
  pains: string[];
  desires: string[];
  language: string[];
}

interface Gap {
  id: string;
  angle: string;
  description: string;
  opportunity: string;
}

export default function AudienceResearchPage() {
  const [brandName, setBrandName] = useState("");
  const [competitors, setCompetitors] = useState("");
  const [brandProfileId, setBrandProfileId] = useState("");
  const [loading, setLoading] = useState(false);
  const [research, setResearch] = useState<{
    personas: Persona[];
    gaps: Gap[];
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const workspaceId = localStorage.getItem("workspaceId");
    if (!workspaceId) return;
    const res = await fetch("/api/audience-research", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-workspace-id": workspaceId,
      },
      body: JSON.stringify({
        brandProfileId: brandProfileId || undefined,
        brandName,
        competitors: competitors.split(",").map((c) => c.trim()).filter(Boolean),
      }),
    });
    const data = await res.json();
    if (data.researchId) {
      setTimeout(() => pollResearch(data.researchId), 5000);
    }
    setLoading(false);
  };

  const pollResearch = async (id: string) => {
    const workspaceId = localStorage.getItem("workspaceId");
    const res = await fetch(`/api/audience-research?id=${id}`, {
      headers: { "x-workspace-id": workspaceId! },
    });
    const data = await res.json();
    if (data.research?.status === "complete") {
      setResearch({ personas: data.personas, gaps: data.gaps });
    } else if (data.research?.status === "failed") {
      alert("Research failed");
    } else {
      setTimeout(() => pollResearch(id), 5000);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Audience Research</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Collect reviews and discussions from Reddit. Claude clusters them into personas
          with pains, desires, and language. Also identifies gaps competitors aren&apos;t using.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-[var(--border)] bg-[var(--card)] p-6">
        <div>
          <label className="text-sm font-medium">Brand Name</label>
          <input
            type="text"
            value={brandName}
            onChange={(e) => setBrandName(e.target.value)}
            placeholder="Your brand"
            className="mt-1 w-full rounded-md border border-[var(--input)] bg-[var(--secondary)] px-4 py-2 text-[var(--foreground)]"
            required
          />
        </div>
        <div>
          <label className="text-sm font-medium">Competitors (comma-separated)</label>
          <input
            type="text"
            value={competitors}
            onChange={(e) => setCompetitors(e.target.value)}
            placeholder="Competitor 1, Competitor 2"
            className="mt-1 w-full rounded-md border border-[var(--input)] bg-[var(--secondary)] px-4 py-2 text-[var(--foreground)]"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="rounded-md bg-[var(--primary)] px-6 py-2.5 font-medium text-[var(--primary-foreground)] hover:opacity-90 disabled:opacity-50"
        >
          {loading ? "Researching..." : "Start Research"}
        </button>
      </form>

      {research && (
        <div className="space-y-6">
          <div>
            <h2 className="mb-4 text-lg font-bold">Personas</h2>
            <div className="grid gap-4 md:grid-cols-2">
              {research.personas.map((p) => (
                <div key={p.id} className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-4">
                  <h3 className="font-bold">{p.name}</h3>
                  <p className="mt-1 text-sm text-[var(--muted-foreground)]">{p.description}</p>
                  <div className="mt-3 space-y-2">
                    <div>
                      <p className="text-xs font-medium text-red-400">Pains</p>
                      <ul className="mt-1 text-sm text-[var(--muted-foreground)]">
                        {p.pains?.map((pain, i) => <li key={i}>• {pain}</li>)}
                      </ul>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-green-400">Desires</p>
                      <ul className="mt-1 text-sm text-[var(--muted-foreground)]">
                        {p.desires?.map((d, i) => <li key={i}>• {d}</li>)}
                      </ul>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-blue-400">Language</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {p.language?.map((l, i) => (
                          <span key={i} className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-xs">{l}</span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h2 className="mb-4 text-lg font-bold">Gaps (Untapped Angles)</h2>
            <div className="space-y-3">
              {research.gaps.map((g) => (
                <div key={g.id} className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-4">
                  <h3 className="font-bold text-[var(--primary)]">{g.angle}</h3>
                  <p className="mt-1 text-sm text-[var(--muted-foreground)]">{g.description}</p>
                  <p className="mt-2 text-sm font-medium">Opportunity: {g.opportunity}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
