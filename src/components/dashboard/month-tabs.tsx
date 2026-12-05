"use client";

import { monthLabel } from "@/lib/finance/calculations";
import { cn } from "@/lib/utils";

export function MonthTabs({
  months,
  selected,
  onSelect,
}: {
  months: string[];
  selected: string | null;
  onSelect: (month: string) => void;
}) {
  if (months.length === 0) return null;

  return (
    <div className="flex items-center gap-1 overflow-x-auto pb-1">
      {months.map((m) => (
        <button
          key={m}
          onClick={() => onSelect(m)}
          className={cn(
            "whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
            m === selected
              ? "bg-neutral-900 text-white"
              : "text-neutral-600 hover:bg-neutral-100"
          )}
        >
          {monthLabel(m)}
        </button>
      ))}
    </div>
  );
}
