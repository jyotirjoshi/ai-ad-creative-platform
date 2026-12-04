"use client";

import { useChat } from "@ai-sdk/react";
import { useState } from "react";
import { DefaultChatTransport } from "ai";
import { useWorkspace } from "@/lib/workspace-context";

export default function ChatPage() {
  const { workspaceId } = useWorkspace();
  const [input, setInput] = useState("");
  const { messages, sendMessage, status } = useChat({
    transport: new DefaultChatTransport({ api: "/api/chat", headers: { "x-workspace-id": workspaceId || "" } }),
  });
  const isLoading = status === "submitted" || status === "streaming";
  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => setInput(event.target.value);
  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!input.trim() || isLoading) return;
    void sendMessage({ text: input }, {  headers: { "x-workspace-id": workspaceId || "" } });
    setInput("");
  };

  return (
    <div className="flex h-[calc(100vh-8rem)] flex-col">
      <div>
        <h1 className="text-2xl font-bold">Chat with Agent</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Ask the agent to generate ads, launch campaigns, or check performance.
          It will ask for confirmation before spending credits or budget.
        </p>
      </div>

      <div className="mt-4 flex-1 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--card)] p-4">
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

      <form onSubmit={handleSubmit} className="mt-4 flex gap-4">
        <input
          value={input}
          onChange={handleInputChange}
          placeholder="e.g. Make 10 more like the winner"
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
