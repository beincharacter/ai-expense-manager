import { formatINR } from "@/lib/finance/calculations";
import { cn } from "@/lib/utils";

interface SummaryCardsProps {
  totalExpensesPaise: number;
  totalIncomePaise: number;
  netCashFlowPaise: number;
  transactionCount: number;
}

export function SummaryCards({
  totalExpensesPaise,
  totalIncomePaise,
  netCashFlowPaise,
  transactionCount,
}: SummaryCardsProps) {
  const cards = [
    { label: "Total Expenses", value: formatINR(totalExpensesPaise) },
    { label: "Total Income", value: formatINR(totalIncomePaise) },
    {
      label: "Net Cash Flow",
      value: formatINR(netCashFlowPaise),
      tone: netCashFlowPaise >= 0 ? "positive" : "negative",
    },
    { label: "Transactions", value: String(transactionCount) },
  ] as const;

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {cards.map((card, i) => (
        <div
          key={card.label}
          className="animate-enter rounded-lg border border-neutral-200 p-4 transition-colors duration-150 hover:border-neutral-300"
          style={{ animationDelay: `${i * 30}ms` }}
        >
          <p className="text-xs text-neutral-500">{card.label}</p>
          <p
            className={cn(
              "mt-1.5 text-xl font-semibold tabular-nums",
              "tone" in card && card.tone === "negative" ? "text-red-600" : "text-neutral-900"
            )}
          >
            {card.value}
          </p>
        </div>
      ))}
    </div>
  );
}
