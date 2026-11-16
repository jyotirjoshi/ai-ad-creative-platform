"use client";

import { useEffect, useState } from "react";

const PLANS = [
  { name: "free", price: "$0", credits: "100/mo", seats: "1", workspaces: "1" },
  { name: "starter", price: "$29", credits: "1,000/mo", seats: "3", workspaces: "3" },
  { name: "pro", price: "$99", credits: "5,000/mo", seats: "10", workspaces: "10" },
  { name: "scale", price: "$299", credits: "20,000/mo", seats: "50", workspaces: "50" },
];

export default function BillingPage() {
  const [usage, setUsage] = useState<any>(null);

  useEffect(() => {
    const workspaceId = localStorage.getItem("workspaceId");
    if (!workspaceId) return;
    fetch("/api/billing", { headers: { "x-workspace-id": workspaceId } })
      .then((r) => r.json())
      .then(setUsage);
  }, []);

  const handleUpgrade = async (plan: string) => {
    const workspaceId = localStorage.getItem("workspaceId");
    if (!workspaceId) return;
    const res = await fetch("/api/billing", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-workspace-id": workspaceId },
      body: JSON.stringify({ plan }),
    });
    const data = await res.json();
    if (data.checkoutUrl) window.location.href = data.checkoutUrl;
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Credits, Plans & Workspaces</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Every generation has a credit cost, charged before the job starts. Failed jobs refund credits.
        </p>
      </div>

      {usage && (
        <div className="grid grid-cols-3 gap-4">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-4">
            <p className="text-sm text-[var(--muted-foreground)]">Current Plan</p>
            <p className="mt-1 text-xl font-bold capitalize">{usage.plan}</p>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-4">
            <p className="text-sm text-[var(--muted-foreground)]">Credits</p>
            <p className="mt-1 text-xl font-bold">
              {usage.credits?.remaining || 0} <span className="text-sm text-[var(--muted-foreground)]">/ {usage.credits?.monthly || 0}</span>
            </p>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-4">
            <p className="text-sm text-[var(--muted-foreground)]">Team Seats</p>
            <p className="mt-1 text-xl font-bold">{usage.memberCount} <span className="text-sm text-[var(--muted-foreground)]">/ {usage.limits?.seatLimit}</span></p>
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {PLANS.map((plan) => {
          const isCurrent = usage?.plan === plan.name;
          return (
            <div
              key={plan.name}
              className={`rounded-lg border p-6 ${
                isCurrent ? "border-[var(--primary)] bg-[var(--card)]" : "border-[var(--border)] bg-[var(--card)]"
              }`}
            >
              <h3 className="text-lg font-bold capitalize">{plan.name}</h3>
              <p className="mt-1 text-2xl font-bold">{plan.price}<span className="text-sm font-normal text-[var(--muted-foreground)]">/mo</span></p>
              <div className="mt-4 space-y-2 text-sm text-[var(--muted-foreground)]">
                <p>✓ {plan.credits} credits</p>
                <p>✓ {plan.seats} seats</p>
                <p>✓ {plan.workspaces} workspaces</p>
              </div>
              <button
                onClick={() => handleUpgrade(plan.name)}
                disabled={isCurrent}
                className={`mt-4 w-full rounded-md py-2 text-sm font-medium ${
                  isCurrent
                    ? "bg-[var(--accent)] text-[var(--muted-foreground)]"
                    : "bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-90"
                }`}
              >
                {isCurrent ? "Current Plan" : `Upgrade to ${plan.name}`}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
