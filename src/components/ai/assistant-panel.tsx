"use client";

import { useState } from "react";
import { useAppData } from "@/components/shared/app-data-context";
import { buildToolContext } from "@/lib/ai/tools";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

const SUGGESTED_QUESTIONS = [
  "What was my biggest expense this month?",
  "How much did I spend on food?",
  "What recurring payments did you identify?",
  "Compare this month with the previous one.",
];

export function AssistantPanel() {
  const { transactions, selectedMonth } = useAppData();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [notConfigured, setNotConfigured] = useState(false);

  const ask = async (question: string) => {
    if (!question.trim() || loading) return;
    const userMessage: ChatMessage = { role: "user", content: question };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setInput("");
    setLoading(true);

    const context = buildToolContext(transactions, question, selectedMonth);

    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          context,
          history: messages.slice(-8),
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        if (res.status === 503) setNotConfigured(true);
        setMessages((m) => [...m, { role: "assistant", content: data.error ?? "Something went wrong." }]);
        return;
      }

      setMessages((m) => [...m, { role: "assistant", content: data.answer }]);
    } catch {
      setMessages((m) => [...m, { role: "assistant", content: "Could not reach the AI assistant." }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-lg border border-neutral-200 flex flex-col h-[520px]">
      <div className="px-4 py-3 border-b border-neutral-100">
        <h2 className="text-sm font-semibold text-neutral-800">Ask AI</h2>
        <p className="text-xs text-neutral-400">
          Answers are grounded in your imported transaction data only.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {messages.length === 0 && (
          <div className="space-y-2">
            {SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                onClick={() => ask(q)}
                className="press-feedback block w-full text-left text-sm rounded-md border border-neutral-200 px-3 py-2 text-neutral-600 transition-colors duration-150 hover:bg-neutral-50 hover:border-neutral-300"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        {messages.map((m, i) => (
          <div
            key={i}
            className={
              m.role === "user"
                ? "animate-enter ml-auto max-w-[85%] rounded-lg bg-indigo-600 text-white px-3 py-2 text-sm"
                : "animate-enter mr-auto max-w-[85%] rounded-lg bg-neutral-100 text-neutral-800 px-3 py-2 text-sm whitespace-pre-wrap"
            }
          >
            {m.content}
          </div>
        ))}
        {loading && <div className="animate-enter text-xs text-neutral-400">Thinking…</div>}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
        className="border-t border-neutral-100 p-3 flex gap-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={notConfigured ? "AI assistant not configured" : "Ask about your spending…"}
          disabled={notConfigured}
          className="flex-1 rounded-md border border-neutral-200 px-3 py-1.5 text-sm placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:bg-neutral-50"
        />
        <button
          type="submit"
          disabled={loading || notConfigured}
          className="press-feedback rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-indigo-700 disabled:opacity-50"
        >
          Ask
        </button>
      </form>
    </div>
  );
}
