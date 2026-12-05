"use client";

import { useAppData } from "@/components/shared/app-data-context";
import { AssistantPanel } from "@/components/ai/assistant-panel";
import { generateSpendingInsights } from "@/lib/ai/insights";
import { formatINR, monthLabel } from "@/lib/finance/calculations";
import { cn } from "@/lib/utils";

export default function InsightsPage() {
  const { transactions, isLoading, selectedMonth } = useAppData();

  if (isLoading) return <p className="text-sm text-neutral-400">Loading…</p>;
  if (transactions.length === 0 || !selectedMonth) {
    return <p className="text-sm text-neutral-400">Upload a statement to see AI insights.</p>;
  }

  const insights = generateSpendingInsights(transactions, selectedMonth);

  return (
    <div className="space-y-4">
      <h1 className="animate-enter text-lg font-semibold text-neutral-900">AI Insights — {monthLabel(selectedMonth)}</h1>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-4">
        <div className="space-y-3">
          {insights.length === 0 && (
            <p className="text-sm text-neutral-400">No notable patterns detected yet this month.</p>
          )}
          {insights.map((insight, i) => (
            <div
              key={insight.id}
              className="animate-enter rounded-lg border border-neutral-200 p-4 transition-colors duration-150 hover:border-neutral-300"
              style={{ animationDelay: `${Math.min(i, 6) * 40}ms` }}
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-semibold text-neutral-900">{insight.title}</h3>
                <ConfidenceBadge confidence={insight.confidence} />
              </div>
              <p className="mt-1.5 text-sm text-neutral-600">{insight.explanation}</p>
              <div className="mt-2 flex flex-wrap gap-3 text-xs text-neutral-400">
                {insight.amountPaise !== undefined && <span>Amount: {formatINR(insight.amountPaise)}</span>}
                {insight.percent !== undefined && <span>{insight.percent.toFixed(1)}%</span>}
                {insight.comparisonPeriod && <span>{insight.comparisonPeriod}</span>}
                {insight.supportingTransactionIds && (
                  <span>{insight.supportingTransactionIds.length} supporting transaction(s)</span>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="animate-enter" style={{ animationDelay: "60ms" }}>
          <AssistantPanel />
        </div>
      </div>
    </div>
  );
}

function ConfidenceBadge({ confidence }: { confidence: "high" | "medium" | "low" }) {
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium",
        confidence === "high" && "bg-emerald-50 text-emerald-700",
        confidence === "medium" && "bg-amber-50 text-amber-700",
        confidence === "low" && "bg-neutral-100 text-neutral-500"
      )}
    >
      {confidence} confidence
    </span>
  );
}
