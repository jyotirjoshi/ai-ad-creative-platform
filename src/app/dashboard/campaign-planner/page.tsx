"use client";


import { useChat } from "@ai-sdk/react";
import { useState } from "react";
import { DefaultChatTransport } from "ai";
import { useWorkspace } from "@/lib/workspace-context";

export default function CampaignPlannerPage() {
  const [brandProfileId, setBrandProfileId] = useState("");
  const [researchId, setResearchId] = useState("");

  const { workspaceId } = useWorkspace();
  const [input, setInput] = useState("");
  const { messages, sendMessage, status } = useChat({
    transport: new DefaultChatTransport({ api: "/api/campaign-planner", headers: { "x-workspace-id": workspaceId || "" } }),
  });
  const isLoading = status === "submitted" || status === "streaming";
  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => setInput(event.target.value);
  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!input.trim() || isLoading) return;
    void sendMessage({ text: input }, { body: { brandProfileId, researchId }, headers: { "x-workspace-id": workspaceId || "" } });
    setInput("");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Campaign Planner</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          The AI agent reads your brand profile, personas, Radar winners, and past learnings
          to propose a campaign. Approve or edit before anything is generated.
        </p>
      </div>

      <div className="flex gap-4">
        <div className="flex-1">
          <label className="text-sm font-medium">Brand Profile ID (optional)</label>
          <input
            type="text"
            value={brandProfileId}
            onChange={(e) => setBrandProfileId(e.target.value)}
            placeholder="UUID from Brand Learning"
            className="mt-1 w-full rounded-md border border-[var(--input)] bg-[var(--secondary)] px-4 py-2 text-sm text-[var(--foreground)]"
          />
        </div>
        <div className="flex-1">
          <label className="text-sm font-medium">Research ID (optional)</label>
          <input
            type="text"
            value={researchId}
            onChange={(e) => setResearchId(e.target.value)}
            placeholder="UUID from Audience Research"
            className="mt-1 w-full rounded-md border border-[var(--input)] bg-[var(--secondary)] px-4 py-2 text-sm text-[var(--foreground)]"
          />
        </div>
      </div>

      <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-4" style={{ minHeight: "400px" }}>
        <div className="space-y-4">
          {messages.map((m) => (
            <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[80%] rounded-lg px-4 py-2 ${
                  m.role === "user"
                    ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                    : "bg-[var(--secondary)] text-[var(--foreground)]"
                }`}
              >
                <p className="whitespace-pre-wrap text-sm">{m.parts.filter(p => p.type === "text").map(p => p.text).join("")}</p>
              </div>
            </div>
          ))}
          {isLoading && (
            <div className="text-sm text-[var(--muted-foreground)]">Agent is thinking...</div>
          )}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex gap-4">
        <input
          value={input}
          onChange={handleInputChange}
          placeholder="Ask the agent to plan a campaign..."
          className="flex-1 rounded-md border border-[var(--input)] bg-[var(--secondary)] px-4 py-2.5 text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
        />
        <button
          type="submit"
          disabled={isLoading}
          className="rounded-md bg-[var(--primary)] px-6 py-2.5 font-medium text-[var(--primary-foreground)] hover:opacity-90 disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </div>
  );
}
