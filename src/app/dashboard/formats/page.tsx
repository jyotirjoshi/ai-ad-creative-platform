"use client";

import { useEffect, useState } from "react";

export default function FormatsPage() {
  const [formats, setFormats] = useState<Array<{
    id: string;
    key: string;
    name: string;
    description: string | null;
    isBuiltin: boolean;
    fields: Array<{ key: string; label: string }>;
  }>>([]);
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    const workspaceId = localStorage.getItem("workspaceId");
    fetch("/api/formats", { headers: { "x-workspace-id": workspaceId || "" } })
      .then((r) => r.json())
      .then((data) => setFormats(data.formats || []));
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Format Library</h1>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Each format has a prompt recipe, layout, and fields. The agent picks formats,
            and you can add your own.
          </p>
        </div>
        <button onClick={() => setShowForm(!showForm)} className="rounded-md bg-[var(--primary)] px-4 py-2 text-sm font-medium text-[var(--primary-foreground)]">
          {showForm ? "Cancel" : "Add Format"}
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {formats.map((f) => (
          <div key={f.id} className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold">{f.name}</h3>
              {f.isBuiltin && <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-xs">Built-in</span>}
            </div>
            {f.description && <p className="mt-1 text-sm text-[var(--muted-foreground)]">{f.description}</p>}
            <div className="mt-3">
              <p className="text-xs font-medium text-[var(--muted-foreground)]">Fields:</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {f.fields?.map((field: { key: string; label: string }) => (
                  <span key={field.key} className="rounded-full bg-[var(--secondary)] px-2 py-0.5 text-xs">
                    {field.label}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
