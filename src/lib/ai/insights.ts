import type { Transaction } from "@/types/transaction";
import {
  formatINR,
  getCategoryBreakdown,
  getMonthsWithData,
  monthLabel,
} from "@/lib/finance/calculations";
import { compareMonths } from "@/lib/finance/comparisons";
import { detectRecurringTransactions } from "@/lib/finance/recurring";

export interface Insight {
  id: string;
  title: string;
  explanation: string;
  amountPaise?: number;
  percent?: number;
  comparisonPeriod?: string;
  supportingCategory?: string;
  supportingTransactionIds?: string[];
  confidence: "high" | "medium" | "low";
}

/**
 * Generates spending insights entirely from deterministic calculations
 * already validated elsewhere (calculations.ts, comparisons.ts,
 * recurring.ts). No LLM call -- every claim here traces back to a
 * specific aggregate so it can't be fabricated. This is the data the
 * AI Insights page shows directly, and the same data the chat assistant
 * is grounded in.
 */
export function generateSpendingInsights(transactions: Transaction[], month: string): Insight[] {
  const insights: Insight[] = [];
  const months = getMonthsWithData(transactions);
  const monthIdx = months.indexOf(month);
  const previousMonth = monthIdx > 0 ? months[monthIdx - 1] : null;

  const breakdown = getCategoryBreakdown(transactions, month);

  if (previousMonth) {
    let comparison;
    try {
      comparison = compareMonths(transactions, previousMonth, month);
    } catch {
      comparison = null;
    }

    if (comparison) {
      for (const delta of comparison.categoryDeltas.slice(0, 3)) {
        if (Math.abs(delta.deltaPaise) < 5000) continue; // ignore noise under ₹50
        const direction = delta.deltaPaise > 0 ? "increased" : "decreased";
        insights.push({
          id: `category-delta-${delta.category}`,
          title: `${delta.category} spending ${direction}`,
          explanation: `Your ${delta.category} spending ${direction} from ${formatINR(delta.monthAPaise)} in ${monthLabel(previousMonth)} to ${formatINR(delta.monthBPaise)} in ${monthLabel(month)}${
            delta.deltaPercent !== null ? ` (${delta.deltaPercent > 0 ? "+" : ""}${delta.deltaPercent.toFixed(0)}%)` : ""
          }.`,
          amountPaise: Math.abs(delta.deltaPaise),
          percent: delta.deltaPercent ?? undefined,
          comparisonPeriod: `${monthLabel(previousMonth)} vs ${monthLabel(month)}`,
          supportingCategory: delta.category,
          confidence: delta.deltaPercent === null ? "low" : "high",
        });
      }
    }
  }

  if (breakdown.length > 0) {
    const top = breakdown[0];
    insights.push({
      id: `top-category-${top.category}`,
      title: `${top.category} is your biggest expense category`,
      explanation: `${top.category} accounts for ${top.percentOfExpenses.toFixed(0)}% of your total expenses in ${monthLabel(
        month
      )}, across ${top.transactionCount} transaction${top.transactionCount === 1 ? "" : "s"}.`,
      amountPaise: top.totalPaise,
      percent: top.percentOfExpenses,
      supportingCategory: top.category,
      confidence: "high",
    });
  }

  const monthTx = transactions.filter((t) => t.transactionDate.startsWith(month));
  const foodDeliveryTx = monthTx.filter(
    (t) => t.category === "Food & Dining" && t.type === "expense"
  );
  if (foodDeliveryTx.length >= 5) {
    insights.push({
      id: "food-dining-frequency",
      title: `${foodDeliveryTx.length} food & dining transactions this month`,
      explanation: `You made ${foodDeliveryTx.length} Food & Dining payments in ${monthLabel(month)}, totaling ${formatINR(
        foodDeliveryTx.reduce((s, t) => s + t.amount, 0)
      )}.`,
      amountPaise: foodDeliveryTx.reduce((s, t) => s + t.amount, 0),
      supportingCategory: "Food & Dining",
      supportingTransactionIds: foodDeliveryTx.map((t) => t.id),
      confidence: "high",
    });
  }

  const recurring = detectRecurringTransactions(transactions).filter((g) =>
    g.monthsSeen.includes(month)
  );
  if (recurring.length > 0) {
    insights.push({
      id: "recurring-payments",
      title: `${recurring.length} likely recurring payment${recurring.length === 1 ? "" : "s"} detected`,
      explanation: `${recurring
        .map((r) => `${r.merchant} (${formatINR(r.averageAmountPaise)}/occurrence)`)
        .join(", ")} appear across multiple months with a consistent amount, suggesting a subscription or recurring bill.`,
      supportingTransactionIds: recurring.flatMap((r) => r.occurrences.map((o) => o.id)),
      confidence: "medium",
    });
  }

  const needsReviewCount = monthTx.filter((t) => t.needsReview).length;
  if (needsReviewCount > 0) {
    insights.push({
      id: "needs-review",
      title: `${needsReviewCount} transaction${needsReviewCount === 1 ? "" : "s"} flagged for review`,
      explanation: `${needsReviewCount} transaction${
        needsReviewCount === 1 ? " was" : "s were"
      } categorized with low confidence or ambiguous counterparties this month. Review them on the Transactions page.`,
      confidence: "low",
    });
  }

  return insights;
}
