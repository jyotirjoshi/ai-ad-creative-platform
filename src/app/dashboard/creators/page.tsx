"use client";

import { useEffect, useState } from "react";

interface Creator {
  id: string;
  name: string;
  description: string;
  referenceSheetUrl: string;
  voiceName: string;
  isBuiltin: boolean;
}

export default function CreatorsPage() {
  const [creators, setCreators] = useState<Creator[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    name: "",
    description: "",
    gender: "female",
    ageRange: "25-30",
    ethnicity: "mixed",
    outfit: "casual streetwear",
    setting: "bedroom with ring light",
    style: "authentic UGC creator",
  });

  useEffect(() => {
    fetchCreators();
  }, []);

  const fetchCreators = async () => {
    const workspaceId = localStorage.getItem("workspaceId");
    if (!workspaceId) return;
    const res = await fetch("/api/creators", {
      headers: { "x-workspace-id": workspaceId },
    });
    const data = await res.json();
    setCreators(data.creators || []);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const workspaceId = localStorage.getItem("workspaceId");
    if (!workspaceId) return;
    await fetch("/api/creators", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-workspace-id": workspaceId,
      },
      body: JSON.stringify(form),
    });
    setForm({ ...form, name: "", description: "" });
    setShowForm(false);
    setTimeout(fetchCreators, 3000);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">AI Creator Studio</h1>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Each creator has a reference sheet (face, outfit, setting) and a saved voice.
            The same face is reused across videos. Don&apos;t use real people without a licence.
          </p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="rounded-md bg-[var(--primary)] px-4 py-2 text-sm font-medium text-[var(--primary-foreground)]"
        >
          {showForm ? "Cancel" : "Create Creator"}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="space-y-4 rounded-lg border border-[var(--border)] bg-[var(--card)] p-6">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium">Name</label>
              <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1 w-full rounded-md border border-[var(--input)] bg-[var(--secondary)] px-3 py-2 text-sm" required />
            </div>
            <div>
              <label className="text-sm font-medium">Description</label>
              <input type="text" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="mt-1 w-full rounded-md border border-[var(--input)] bg-[var(--secondary)] px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-medium">Gender</label>
              <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className="mt-1 w-full rounded-md border border-[var(--input)] bg-[var(--secondary)] px-3 py-2 text-sm">
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="non-binary">Non-binary</option>
              </select>
            </div>
            <div>
              <label className="text-sm font-medium">Age Range</label>
              <input type="text" value={form.ageRange} onChange={(e) => setForm({ ...form, ageRange: e.target.value })} className="mt-1 w-full rounded-md border border-[var(--input)] bg-[var(--secondary)] px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-medium">Ethnicity</label>
              <input type="text" value={form.ethnicity} onChange={(e) => setForm({ ...form, ethnicity: e.target.value })} className="mt-1 w-full rounded-md border border-[var(--input)] bg-[var(--secondary)] px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-medium">Outfit</label>
              <input type="text" value={form.outfit} onChange={(e) => setForm({ ...form, outfit: e.target.value })} className="mt-1 w-full rounded-md border border-[var(--input)] bg-[var(--secondary)] px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-medium">Setting</label>
              <input type="text" value={form.setting} onChange={(e) => setForm({ ...form, setting: e.target.value })} className="mt-1 w-full rounded-md border border-[var(--input)] bg-[var(--secondary)] px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-medium">Style</label>
              <input type="text" value={form.style} onChange={(e) => setForm({ ...form, style: e.target.value })} className="mt-1 w-full rounded-md border border-[var(--input)] bg-[var(--secondary)] px-3 py-2 text-sm" />
            </div>
          </div>
          <button type="submit" className="rounded-md bg-[var(--primary)] px-6 py-2.5 text-sm font-medium text-[var(--primary-foreground)]">
            Generate Creator (10 credits)
          </button>
        </form>
      )}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {creators.map((c) => (
          <div key={c.id} className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--card)]">
            {c.referenceSheetUrl && (
              <img src={c.referenceSheetUrl} alt={c.name} className="h-48 w-full object-cover" />
            )}
            <div className="p-3">
              <div className="flex items-center justify-between">
                <h3 className="font-medium">{c.name}</h3>
                {c.isBuiltin && <span className="text-xs text-[var(--muted-foreground)]">Built-in</span>}
              </div>
              {c.description && <p className="mt-1 text-xs text-[var(--muted-foreground)]">{c.description}</p>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
