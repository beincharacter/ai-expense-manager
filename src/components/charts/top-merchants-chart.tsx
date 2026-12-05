"use client";

import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import type { MerchantTotal } from "@/lib/finance/calculations";
import { formatINR } from "@/lib/finance/calculations";

export function TopMerchantsChart({ data }: { data: MerchantTotal[] }) {
  if (data.length === 0) {
    return (
      <div className="h-[260px] flex items-center justify-center text-sm text-neutral-400">
        No merchant spending yet.
      </div>
    );
  }

  const chartData = [...data].reverse().map((d) => ({
    merchant: d.merchant.length > 22 ? d.merchant.slice(0, 20) + "…" : d.merchant,
    fullMerchant: d.merchant,
    Spent: d.totalPaise / 100,
    count: d.transactionCount,
  }));

  return (
    <ResponsiveContainer width="100%" height={Math.max(260, chartData.length * 32)}>
      <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 16, left: 0, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" horizontal={false} />
        <XAxis type="number" tick={{ fontSize: 12, fill: "#737373" }} axisLine={false} tickLine={false} />
        <YAxis
          type="category"
          dataKey="merchant"
          tick={{ fontSize: 12, fill: "#404040" }}
          axisLine={false}
          tickLine={false}
          width={140}
        />
        <Tooltip
          formatter={(value, _name, props) => {
            const payload = props.payload as { count: number; fullMerchant: string };
            return [`${formatINR(Number(value) * 100)} · ${payload.count} txn`, payload.fullMerchant];
          }}
          contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e5e5e5" }}
        />
        <Bar dataKey="Spent" fill="#4f46e5" radius={[0, 4, 4, 0]} barSize={16} />
      </BarChart>
    </ResponsiveContainer>
  );
}
