"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const navItems = [
  { href: "/dashboard", label: "Overview", icon: "📊" },
  { href: "/dashboard/brand-learning", label: "Brand Learning", icon: "🔍" },
  { href: "/dashboard/ad-radar", label: "Ad Radar", icon: "📡" },
  { href: "/dashboard/audience-research", label: "Audience Research", icon: "👥" },
  { href: "/dashboard/campaign-planner", label: "Campaign Planner", icon: "📋" },
  { href: "/dashboard/formats", label: "Format Library", icon: "🎨" },
  { href: "/dashboard/static-ads", label: "Static Ads", icon: "🖼️" },
  { href: "/dashboard/remix", label: "Remix Anything", icon: "🔄" },
  { href: "/dashboard/creators", label: "Creator Studio", icon: "🎭" },
  { href: "/dashboard/ugc-videos", label: "UGC Videos", icon: "📹" },
  { href: "/dashboard/approval-queue", label: "Approval Queue", icon: "✅" },
  { href: "/dashboard/calendar", label: "Calendar", icon: "📅" },
  { href: "/dashboard/meta-launch", label: "Meta Launch", icon: "🚀" },
  { href: "/dashboard/results", label: "Results", icon: "📈" },
  { href: "/dashboard/learnings", label: "Learnings", icon: "🧠" },
  { href: "/dashboard/billing", label: "Billing", icon: "💳" },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-[var(--background)]">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 transform border-r border-[var(--border)] bg-[var(--card)] transition-transform md:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 items-center border-b border-[var(--border)] px-6">
          <Link href="/dashboard" className="text-lg font-bold text-[var(--foreground)]">
            AI Ad Creative
          </Link>
        </div>
        <nav className="space-y-1 overflow-y-auto p-3" style={{ maxHeight: "calc(100vh - 4rem)" }}>
          {navItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors ${
                  active
                    ? "bg-[var(--accent)] text-[var(--foreground)]"
                    : "text-[var(--muted-foreground)] hover:bg-[var(--secondary)] hover:text-[var(--foreground)]"
                }`}
              >
                <span className="text-base">{item.icon}</span>
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main content */}
      <div className="flex-1 md:ml-64">
        <header className="flex h-16 items-center border-b border-[var(--border)] bg-[var(--card)] px-6">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="md:hidden text-[var(--foreground)]"
          >
            ☰
          </button>
          <div className="ml-auto flex items-center gap-4">
            <Link
              href="/dashboard/chat"
              className="rounded-md bg-[var(--primary)] px-4 py-2 text-sm font-medium text-[var(--primary-foreground)] hover:opacity-90"
            >
              Chat with Agent
            </Link>
          </div>
        </header>
        <main className="p-6">{children}</main>
      </div>
    </div>
  );
}
