"use client";

import { useEffect, useState } from "react";

export default function UgcVideosPage() {
  const [form, setForm] = useState({
    conceptId: "",
    creatorId: "",
    brandName: "",
    product: "",
    hook: "",
    persona: "",
    toneWords: "",
    duration: "15",
  });

  useEffect(() => {
    const id = localStorage.getItem("workspaceId");
    if (id) {
      fetch("/api/creators", { headers: { "x-workspace-id": id } })
        .then((r) => r.json())
        .then((data) => {
          if (data.creators?.[0]) setForm((f) => ({ ...f, creatorId: data.creators[0].id }));
        });
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const workspaceId = localStorage.getItem("workspaceId");
    if (!workspaceId) return;
    await fetch("/api/ugc-video", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-workspace-id": workspaceId,
      },
      body: JSON.stringify({
        ...form,
        toneWords: form.toneWords.split(",").map((t) => t.trim()).filter(Boolean),
        duration: parseInt(form.duration),
      }),
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">AI UGC Video Generator</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Pipeline: script → voice (Kokoro) → video (Wan 2.x) → lip-sync (LatentSync) →
          captions (faster-whisper) → assembly (FFmpeg). 25 credits per video.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-[var(--border)] bg-[var(--card)] p-6">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium">Concept ID</label>
            <input type="text" value={form.conceptId} onChange={(e) => setForm({ ...form, conceptId: e.target.value })} className="mt-1 w-full rounded-md border border-[var(--input)] bg-[var(--secondary)] px-3 py-2 text-sm" required />
          </div>
          <div>
            <label className="text-sm font-medium">Creator ID</label>
            <input type="text" value={form.creatorId} onChange={(e) => setForm({ ...form, creatorId: e.target.value })} className="mt-1 w-full rounded-md border border-[var(--input)] bg-[var(--secondary)] px-3 py-2 text-sm" required />
          </div>
          <div>
            <label className="text-sm font-medium">Brand Name</label>
            <input type="text" value={form.brandName} onChange={(e) => setForm({ ...form, brandName: e.target.value })} className="mt-1 w-full rounded-md border border-[var(--input)] bg-[var(--secondary)] px-3 py-2 text-sm" required />
          </div>
          <div>
            <label className="text-sm font-medium">Product</label>
            <input type="text" value={form.product} onChange={(e) => setForm({ ...form, product: e.target.value })} className="mt-1 w-full rounded-md border border-[var(--input)] bg-[var(--secondary)] px-3 py-2 text-sm" required />
          </div>
          <div>
            <label className="text-sm font-medium">Hook</label>
            <input type="text" value={form.hook} onChange={(e) => setForm({ ...form, hook: e.target.value })} className="mt-1 w-full rounded-md border border-[var(--input)] bg-[var(--secondary)] px-3 py-2 text-sm" required />
          </div>
          <div>
            <label className="text-sm font-medium">Persona</label>
            <input type="text" value={form.persona} onChange={(e) => setForm({ ...form, persona: e.target.value })} className="mt-1 w-full rounded-md border border-[var(--input)] bg-[var(--secondary)] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-sm font-medium">Tone Words (comma-separated)</label>
            <input type="text" value={form.toneWords} onChange={(e) => setForm({ ...form, toneWords: e.target.value })} className="mt-1 w-full rounded-md border border-[var(--input)] bg-[var(--secondary)] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-sm font-medium">Duration (seconds)</label>
            <input type="number" value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} min="5" max="60" className="mt-1 w-full rounded-md border border-[var(--input)] bg-[var(--secondary)] px-3 py-2 text-sm" />
          </div>
        </div>
        <button type="submit" className="rounded-md bg-[var(--primary)] px-6 py-2.5 font-medium text-[var(--primary-foreground)]">
          Generate UGC Video (25 credits)
        </button>
      </form>
    </div>
  );
}
