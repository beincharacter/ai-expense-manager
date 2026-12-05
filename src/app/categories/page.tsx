"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAppData } from "@/components/shared/app-data-context";
import {
  getCategoryBreakdown,
  getMonthlySummary,
  getTopMerchants,
  formatINR,
  monthLabel,
} from "@/lib/finance/calculations";
import { compareMonths } from "@/lib/finance/comparisons";
import { cn } from "@/lib/utils";

export default function CategoriesPage() {
  return (
    <Suspense fallback={<p className="text-sm text-neutral-400">Loading…</p>}>
      <CategoriesPageInner />
    </Suspense>
  );
}

function CategoriesPageInner() {
  const { transactions, isLoading, selectedMonth, months } = useAppData();
  const searchParams = useSearchParams();
  const [selected, setSelected] = useState<string | null>(searchParams.get("category"));

  const breakdown = useMemo(
    () => (selectedMonth ? getCategoryBreakdown(transactions, selectedMonth) : []),
    [transactions, selectedMonth]
  );

  if (isLoading) return <p className="text-sm text-neutral-400">Loading…</p>;
  if (transactions.length === 0) {
    return <p className="text-sm text-neutral-400">Upload a statement to see category analysis.</p>;
  }

  const activeCategory = selected && breakdown.some((b) => b.category === selected)
    ? selected
    : breakdown[0]?.category ?? null;

  const activeEntry = breakdown.find((b) => b.category === activeCategory);
  const categoryTx = transactions.filter(
    (t) => t.category === activeCategory && t.transactionDate.startsWith(selectedMonth ?? "")
  );
  const topMerchants = activeCategory
    ? getTopMerchants(categoryTx, undefined, 5)
    : [];

  const monthIndex = months.indexOf(selectedMonth ?? "");
  const previousMonth = monthIndex > 0 ? months[monthIndex - 1] : null;
  let comparisonText: string | null = null;
  if (previousMonth && selectedMonth && activeCategory) {
    try {
      const cmp = compareMonths(transactions, previousMonth, selectedMonth);
      const delta = cmp.categoryDeltas.find((d) => d.category === activeCategory);
      if (delta) {
        const direction = delta.deltaPaise > 0 ? "up" : delta.deltaPaise < 0 ? "down" : "flat";
        comparisonText =
          direction === "flat"
            ? `No change vs ${monthLabel(previousMonth)}.`
            : `${direction === "up" ? "Up" : "Down"} ${formatINR(Math.abs(delta.deltaPaise))} vs ${monthLabel(previousMonth)}${
                delta.deltaPercent !== null ? ` (${delta.deltaPercent > 0 ? "+" : ""}${delta.deltaPercent.toFixed(0)}%)` : ""
              }.`;
      }
    } catch {
      comparisonText = null;
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="animate-enter text-lg font-semibold text-neutral-900">Categories — {selectedMonth ? monthLabel(selectedMonth) : ""}</h1>

      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-4">
        <ul
          className="animate-enter rounded-lg border border-neutral-200 divide-y divide-neutral-100 overflow-hidden"
          style={{ animationDelay: "30ms" }}
        >
          {breakdown.map((entry) => (
            <li key={entry.category}>
              <button
                onClick={() => setSelected(entry.category)}
                className={cn(
                  "press-feedback w-full flex items-center justify-between px-3 py-2.5 text-sm text-left transition-colors duration-150 hover:bg-neutral-50",
                  entry.category === activeCategory && "bg-indigo-50"
                )}
              >
                <span className="text-neutral-700">{entry.category}</span>
                <span className="font-medium text-neutral-900 tabular-nums">{formatINR(entry.totalPaise)}</span>
              </button>
            </li>
          ))}
          {breakdown.length === 0 && (
            <li className="px-3 py-4 text-sm text-neutral-400">No expenses this month.</li>
          )}
        </ul>

        {activeEntry && (
          <div
            key={activeEntry.category}
            className="animate-enter rounded-lg border border-neutral-200 p-4 space-y-4"
            style={{ animationDelay: "60ms" }}
          >
            <div>
              <h2 className="text-base font-semibold text-neutral-900">{activeEntry.category}</h2>
              {comparisonText && <p className="text-sm text-neutral-500 mt-0.5">{comparisonText}</p>}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs text-neutral-500">
              <Stat label="Total spent" value={formatINR(activeEntry.totalPaise)} />
              <Stat label="% of expenses" value={`${activeEntry.percentOfExpenses.toFixed(1)}%`} />
              <Stat label="Transactions" value={String(activeEntry.transactionCount)} />
              <Stat label="Average" value={formatINR(activeEntry.averagePaise)} />
            </div>

            {topMerchants.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold text-neutral-500 mb-1.5">Top merchants</h3>
                <ul className="space-y-1">
                  {topMerchants.map((m) => (
                    <li key={m.merchant} className="flex justify-between text-sm">
                      <span className="text-neutral-700">{m.merchant}</span>
                      <span className="text-neutral-900 font-medium tabular-nums">{formatINR(m.totalPaise)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <h3 className="text-xs font-semibold text-neutral-500 mb-1.5">Transactions</h3>
              <ul className="divide-y divide-neutral-100 max-h-72 overflow-y-auto">
                {categoryTx.map((t) => (
                  <li key={t.id} className="flex justify-between py-1.5 text-sm">
                    <div>
                      <p className="text-neutral-800">{t.merchant ?? t.description}</p>
                      <p className="text-xs text-neutral-400">
                        {new Date(t.transactionDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}
                      </p>
                    </div>
                    <span className="font-medium tabular-nums">{formatINR(t.amount)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p>{label}</p>
      <p className="mt-0.5 text-sm font-semibold text-neutral-900">{value}</p>
    </div>
  );
}
