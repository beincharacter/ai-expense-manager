"use client";

import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from "recharts";
import type { CategoryBreakdownEntry } from "@/lib/finance/calculations";
import { formatINR } from "@/lib/finance/calculations";

const COLORS = [
  "#4f46e5", "#6366f1", "#818cf8", "#a5b4fc", "#c7d2fe",
  "#312e81", "#4338ca", "#3730a3", "#1e1b4b", "#eef2ff", "#9333ea", "#7c3aed", "#6d28d9", "#5b21b6",
];

export function CategoryBreakdownChart({
  data,
  onSelectCategory,
}: {
  data: CategoryBreakdownEntry[];
  onSelectCategory?: (category: string) => void;
}) {
  if (data.length === 0) {
    return (
      <div className="h-[240px] flex items-center justify-center text-sm text-neutral-400">
        No expenses to break down yet.
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={260}>
      <PieChart>
        <Pie
          data={data}
          dataKey="totalPaise"
          nameKey="category"
          innerRadius={55}
          outerRadius={90}
          paddingAngle={1}
          onClick={(entry) => onSelectCategory?.((entry as unknown as CategoryBreakdownEntry).category)}
          cursor={onSelectCategory ? "pointer" : undefined}
        >
          {data.map((entry, i) => (
            <Cell key={entry.category} fill={COLORS[i % COLORS.length]} />
          ))}
        </Pie>
        <Tooltip
          formatter={(value, _name, props) => {
            const payload = props.payload as unknown as CategoryBreakdownEntry;
            return [`${formatINR(Number(value))} (${payload.percentOfExpenses.toFixed(1)}%)`, payload.category];
          }}
          contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e5e5e5" }}
        />
        <Legend
          layout="vertical"
          align="right"
          verticalAlign="middle"
          wrapperStyle={{ fontSize: 12 }}
          formatter={(value) => <span className="text-neutral-600">{value}</span>}
        />
      </PieChart>
    </ResponsiveContainer>
  );
}
