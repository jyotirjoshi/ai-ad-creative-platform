"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export default function DashboardOverview() {
  const [usage, setUsage] = useState<{
    plan: string;
    credits: { monthly: number; used: number; remaining: number };
    memberCount: number;
  } | null>(null);

  useEffect(() => {
    const workspaceId = localStorage.getItem("workspaceId");
    if (workspaceId) {
      fetch("/api/billing", { headers: { "x-workspace-id": workspaceId } })
        .then((r) => r.json())
        .then(setUsage)
        .catch(() => {});
    }
  }, []);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Overview</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Your ad creative pipeline at a glance
        </p>
      </div>

      {/* Credit usage */}
      {usage && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-4">
            <p className="text-sm text-[var(--muted-foreground)]">Plan</p>
            <p className="mt-1 text-xl font-bold capitalize">{usage.plan}</p>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-4">
            <p className="text-sm text-[var(--muted-foreground)]">Credits Remaining</p>
            <p className="mt-1 text-xl font-bold">
              {usage.credits.remaining} / {usage.credits.monthly}
            </p>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-4">
            <p className="text-sm text-[var(--muted-foreground)]">Team Seats</p>
            <p className="mt-1 text-xl font-bold">{usage.memberCount}</p>
          </div>
        </div>
      )}

      {/* Pipeline steps */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <PipelineCard
          href="/dashboard/brand-learning"
          title="1. Brand Learning"
          description="Crawl your site and extract a brand profile"
          icon="🔍"
        />
        <PipelineCard
          href="/dashboard/ad-radar"
          title="2. Ad Radar"
          description="Pull competitor ads and find winners"
          icon="📡"
        />
        <PipelineCard
          href="/dashboard/audience-research"
          title="3. Audience Research"
          description="Cluster reviews into personas and find gaps"
          icon="👥"
        />
        <PipelineCard
          href="/dashboard/campaign-planner"
          title="4. Campaign Planner"
          description="Let the AI agent propose a campaign"
          icon="📋"
        />
        <PipelineCard
          href="/dashboard/static-ads"
          title="5-6. Generate Ads"
          description="Create static ad variants with Qwen-Image"
          icon="🖼️"
        />
        <PipelineCard
          href="/dashboard/remix"
          title="7. Remix Anything"
          description="Rebuild competitor ads for your brand"
          icon="🔄"
        />
        <PipelineCard
          href="/dashboard/ugc-videos"
          title="8-9. UGC Videos"
          description="AI creators + video pipeline"
          icon="📹"
        />
        <PipelineCard
          href="/dashboard/approval-queue"
          title="10. Approval Queue"
          description="Swipe to approve or reject assets"
          icon="✅"
        />
        <PipelineCard
          href="/dashboard/calendar"
          title="11. Content Calendar"
          description="Schedule posts to social platforms"
          icon="📅"
        />
        <PipelineCard
          href="/dashboard/meta-launch"
          title="12. Meta Launch"
          description="Push approved ads to Meta Ads"
          icon="🚀"
        />
        <PipelineCard
          href="/dashboard/results"
          title="13. Results"
          description="Track performance and detect winners"
          icon="📈"
        />
        <PipelineCard
          href="/dashboard/learnings"
          title="14. Learnings"
          description="See what the AI has learned"
          icon="🧠"
        />
      </div>
    </div>
  );
}

function PipelineCard({
  href,
  title,
  description,
  icon,
}: {
  href: string;
  title: string;
  description: string;
  icon: string;
}) {
  return (
    <Link
      href={href}
      className="block rounded-lg border border-[var(--border)] bg-[var(--card)] p-4 transition-colors hover:border-[var(--primary)]"
    >
      <div className="text-2xl">{icon}</div>
      <h3 className="mt-2 font-medium text-[var(--foreground)]">{title}</h3>
      <p className="mt-1 text-sm text-[var(--muted-foreground)]">{description}</p>
    </Link>
  );
}
