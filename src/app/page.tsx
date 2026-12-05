"use client";

import { useAppData } from "@/components/shared/app-data-context";
import { UploadPanel } from "@/components/upload/upload-panel";
import { MonthTabs } from "@/components/dashboard/month-tabs";
import { SummaryCards } from "@/components/dashboard/summary-cards";
import { SpendingTrendChart } from "@/components/charts/spending-trend-chart";
import { CategoryBreakdownChart } from "@/components/charts/category-breakdown-chart";
import { TopMerchantsChart } from "@/components/charts/top-merchants-chart";
import {
  getCategoryBreakdown,
  getMonthlySummary,
  getMonthlyTrend,
  getTopMerchants,
  monthLabel,
  formatINR,
} from "@/lib/finance/calculations";
import { useRouter } from "next/navigation";

export default function OverviewPage() {
  const { transactions, isLoading, months, selectedMonth, setSelectedMonth } = useAppData();
  const router = useRouter();

  if (isLoading) {
    return <p className="text-sm text-neutral-400">Loading…</p>;
  }

  if (transactions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center text-center py-24 gap-4">
        <h1 className="text-xl font-semibold text-neutral-900">SpendSense</h1>
        <p className="text-sm text-neutral-500 max-w-sm">
          Upload a Google Pay transaction statement PDF to see where your money went.
        </p>
        <UploadPanel />
      </div>
    );
  }

  const month = selectedMonth!;
  const summary = getMonthlySummary(transactions, month);
  const trend = getMonthlyTrend(transactions);
  const categoryBreakdown = getCategoryBreakdown(transactions, month);
  const topMerchants = getTopMerchants(transactions, month, 8);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-neutral-900">SpendSense</h1>
          <p className="text-sm text-neutral-500">{monthLabel(month)}</p>
        </div>
        <UploadPanel />
      </div>

      <MonthTabs months={months} selected={selectedMonth} onSelect={setSelectedMonth} />

      <SummaryCards
        totalExpensesPaise={summary.totalExpensesPaise}
        totalIncomePaise={summary.totalIncomePaise}
        netCashFlowPaise={summary.netCashFlowPaise}
        transactionCount={summary.transactionCount}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs text-neutral-500">
        <InfoCard label="Average daily spend" value={formatINR(summary.averageDailySpendPaise)} />
        <InfoCard
          label="Highest expense"
          value={summary.highestExpense ? formatINR(summary.highestExpense.amount) : "—"}
          sub={summary.highestExpense?.merchant}
        />
        <InfoCard
          label="Most expensive category"
          value={summary.mostExpensiveCategory?.category ?? "—"}
          sub={summary.mostExpensiveCategory ? formatINR(summary.mostExpensiveCategory.totalPaise) : undefined}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel title="Spending trend">
          <SpendingTrendChart data={trend} />
        </Panel>
        <Panel title="Category breakdown">
          <CategoryBreakdownChart
            data={categoryBreakdown}
            onSelectCategory={(c) => router.push(`/categories?category=${encodeURIComponent(c)}`)}
          />
        </Panel>
      </div>

      <Panel title="Top merchants">
        <TopMerchantsChart data={topMerchants} />
      </Panel>

      <Panel title="Recent activity">
        <RecentActivity transactions={transactions} month={month} />
      </Panel>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-neutral-200 p-4">
      <h2 className="text-sm font-semibold text-neutral-800 mb-2">{title}</h2>
      {children}
    </div>
  );
}

function InfoCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg border border-neutral-200 p-3">
      <p>{label}</p>
      <p className="mt-1 text-sm font-semibold text-neutral-900">{value}</p>
      {sub && <p className="text-neutral-400">{sub}</p>}
    </div>
  );
}

function RecentActivity({
  transactions,
  month,
}: {
  transactions: ReturnType<typeof useAppData>["transactions"];
  month: string;
}) {
  const recent = transactions
    .filter((t) => t.transactionDate.startsWith(month))
    .slice(-8)
    .reverse();

  if (recent.length === 0) {
    return <p className="text-sm text-neutral-400">No transactions this month.</p>;
  }

  return (
    <ul className="divide-y divide-neutral-100">
      {recent.map((t) => (
        <li key={t.id} className="flex items-center justify-between py-2 text-sm">
          <div className="min-w-0">
            <p className="truncate text-neutral-800">{t.merchant ?? t.recipient ?? t.description}</p>
            <p className="text-xs text-neutral-400">{t.category}</p>
          </div>
          <span className={t.type === "income" ? "text-emerald-600" : "text-neutral-700"}>
            {t.type === "income" ? "+" : "−"}
            {formatINR(t.amount)}
          </span>
        </li>
      ))}
    </ul>
  );
}
