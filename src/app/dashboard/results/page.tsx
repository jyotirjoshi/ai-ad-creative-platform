"use client";

import { useEffect, useState } from "react";

interface ResultItem {
  asset: { id: string; headline: string; formatKey: string; imageUrl: string };
  result: {
    roas: string;
    cpa: string;
    thumbstopRate: string;
    holdRate: string;
    isWinner: boolean;
    isLoser: boolean;
    spend: string;
    impressions: number;
    pulledAt: string;
  };
}

export default function ResultsPage() {
  const [results, setResults] = useState<ResultItem[]>([]);

  useEffect(() => {
    const workspaceId = localStorage.getItem("workspaceId");
    if (!workspaceId) return;
    fetch("/api/results", { headers: { "x-workspace-id": workspaceId } })
      .then((r) => r.json())
      .then((data) => setResults(data.results || []));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Results & Winner Detection</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Scheduled jobs pull insights per creative. Computes thumbstop rate, hold rate, CPA, and ROAS.
          A creative is a winner if ROAS is above 1.5x the account average.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {results.map((r, i) => (
          <div
            key={i}
            className={`rounded-lg border p-4 ${
              r.result.isWinner
                ? "border-green-500/30 bg-green-500/5"
                : r.result.isLoser
                  ? "border-red-500/30 bg-red-500/5"
                  : "border-[var(--border)] bg-[var(--card)]"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs text-[var(--muted-foreground)]">{r.asset.formatKey}</span>
              {r.result.isWinner && <span className="text-xs font-medium text-green-400">WINNER</span>}
              {r.result.isLoser && <span className="text-xs font-medium text-red-400">LOSER</span>}
            </div>
            {r.asset.imageUrl && (
              <img src={r.asset.imageUrl} alt="" className="mt-2 h-32 w-full rounded object-cover" />
            )}
            <h3 className="mt-2 text-sm font-medium">{r.asset.headline || "Untitled"}</h3>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-[var(--muted-foreground)]">ROAS:</span>{" "}
                <span className="font-medium">{parseFloat(r.result.roas || "0").toFixed(2)}x</span>
              </div>
              <div>
                <span className="text-[var(--muted-foreground)]">CPA:</span>{" "}
                <span className="font-medium">${parseFloat(r.result.cpa || "0").toFixed(2)}</span>
              </div>
              <div>
                <span className="text-[var(--muted-foreground)]">Thumbstop:</span>{" "}
                <span className="font-medium">{(parseFloat(r.result.thumbstopRate || "0") * 100).toFixed(1)}%</span>
              </div>
              <div>
                <span className="text-[var(--muted-foreground)]">Hold:</span>{" "}
                <span className="font-medium">{(parseFloat(r.result.holdRate || "0") * 100).toFixed(1)}%</span>
              </div>
              <div>
                <span className="text-[var(--muted-foreground)]">Spend:</span>{" "}
                <span className="font-medium">${parseFloat(r.result.spend || "0").toFixed(2)}</span>
              </div>
              <div>
                <span className="text-[var(--muted-foreground)]">Impressions:</span>{" "}
                <span className="font-medium">{r.result.impressions || 0}</span>
              </div>
            </div>
          </div>
        ))}
        {results.length === 0 && (
          <div className="col-span-full flex h-48 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--card)]">
            <p className="text-[var(--muted-foreground)]">No results yet. Launch ads and pull insights to see performance.</p>
          </div>
        )}
      </div>
    </div>
  );
}
