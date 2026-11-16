"use client";

import { useEffect, useState } from "react";

interface Learning {
  id: string;
  text: string;
  source: string;
  category: string;
  weight: number;
  createdAt: string;
}

export default function LearningsPage() {
  const [learnings, setLearnings] = useState<Learning[]>([]);

  useEffect(() => {
    const workspaceId = localStorage.getItem("workspaceId");
    if (!workspaceId) return;
    fetch(`/api/results?type=learnings`, { headers: { "x-workspace-id": workspaceId } })
      .then((r) => r.json())
      .then((data) => setLearnings(data.learnings || []));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Learning Loop</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Every result and rejection becomes a short learning. The Planner reads the most relevant ones,
          and winners automatically spawn variations (same hook with a different creator, format, or opening).
        </p>
      </div>

      <div className="space-y-3">
        {learnings.map((l) => (
          <div key={l.id} className="flex items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--card)] p-4">
            <div
              className={`mt-0.5 rounded-full px-2 py-0.5 text-xs font-medium ${
                l.source === "rejection"
                  ? "bg-red-500/20 text-red-400"
                  : l.source === "result"
                    ? "bg-blue-500/20 text-blue-400"
                    : "bg-[var(--accent)] text-[var(--muted-foreground)]"
              }`}
            >
              {l.source}
            </div>
            <div className="flex-1">
              <p className="text-sm">{l.text}</p>
              <div className="mt-1 flex items-center gap-3 text-xs text-[var(--muted-foreground)]">
                {l.category && <span>{l.category}</span>}
                {l.weight > 1 && <span className="text-[var(--primary)]">weight: {l.weight}</span>}
                <span>{new Date(l.createdAt).toLocaleDateString()}</span>
              </div>
            </div>
          </div>
        ))}
        {learnings.length === 0 && (
          <div className="flex h-48 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--card)]">
            <p className="text-[var(--muted-foreground)]">No learnings yet. Approve, reject, or launch ads to generate learnings.</p>
          </div>
        )}
      </div>
    </div>
  );
}
