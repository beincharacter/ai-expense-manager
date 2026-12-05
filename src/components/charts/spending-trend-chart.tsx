"use client";

import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import type { MonthlyTrendPoint } from "@/lib/finance/calculations";
import { formatINR, monthLabel } from "@/lib/finance/calculations";

export function SpendingTrendChart({ data }: { data: MonthlyTrendPoint[] }) {
  if (data.length === 0) {
    return <EmptyState />;
  }

  const chartData = data.map((d) => ({
    month: monthLabel(d.month).split(" ")[0].slice(0, 3),
    fullMonth: monthLabel(d.month),
    Expenses: d.totalExpensesPaise / 100,
    Income: d.totalIncomePaise / 100,
  }));

  return (
    <ResponsiveContainer width="100%" height={240}>
      <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="expensesFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4f46e5" stopOpacity={0.25} />
            <stop offset="100%" stopColor="#4f46e5" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
        <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#737373" }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 12, fill: "#737373" }} axisLine={false} tickLine={false} width={48} />
        <Tooltip
          formatter={(value) => formatINR(Number(value) * 100)}
          labelFormatter={(_, payload) => payload?.[0]?.payload?.fullMonth ?? ""}
          contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e5e5e5" }}
        />
        <Area type="monotone" dataKey="Expenses" stroke="#4f46e5" fill="url(#expensesFill)" strokeWidth={2} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

function EmptyState() {
  return (
    <div className="h-[240px] flex items-center justify-center text-sm text-neutral-400">
      No data yet — upload a statement to see your spending trend.
    </div>
  );
}
