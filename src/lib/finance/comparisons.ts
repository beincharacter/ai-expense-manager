import type { Transaction } from "@/types/transaction";
import { getCategoryBreakdown, getMonthlySummary, getMonthsWithData } from "./calculations";

export interface MonthComparison {
  monthA: string;
  monthB: string;
  expensesDeltaPaise: number;
  expensesDeltaPercent: number | null;
  incomeDeltaPaise: number;
  categoryDeltas: {
    category: string;
    monthAPaise: number;
    monthBPaise: number;
    deltaPaise: number;
    deltaPercent: number | null;
  }[];
}

function percentDelta(before: number, after: number): number | null {
  if (before === 0) return after === 0 ? 0 : null;
  return ((after - before) / before) * 100;
}

/** Compares two months of the *same user's* data. If either month has no
 * imported data, callers must treat it as "missing", not zero. */
export function compareMonths(
  transactions: Transaction[],
  monthA: string,
  monthB: string
): MonthComparison {
  const availableMonths = new Set(getMonthsWithData(transactions));
  if (!availableMonths.has(monthA) || !availableMonths.has(monthB)) {
    throw new Error(
      `Cannot compare: no imported data for ${!availableMonths.has(monthA) ? monthA : monthB}.`
    );
  }

  const summaryA = getMonthlySummary(transactions, monthA);
  const summaryB = getMonthlySummary(transactions, monthB);

  const breakdownA = getCategoryBreakdown(transactions, monthA);
  const breakdownB = getCategoryBreakdown(transactions, monthB);

  const categories = new Set([...breakdownA.map((b) => b.category), ...breakdownB.map((b) => b.category)]);

  const categoryDeltas = [...categories].map((category) => {
    const a = breakdownA.find((b) => b.category === category)?.totalPaise ?? 0;
    const b = breakdownB.find((b) => b.category === category)?.totalPaise ?? 0;
    return {
      category,
      monthAPaise: a,
      monthBPaise: b,
      deltaPaise: b - a,
      deltaPercent: percentDelta(a, b),
    };
  }).sort((x, y) => Math.abs(y.deltaPaise) - Math.abs(x.deltaPaise));

  return {
    monthA,
    monthB,
    expensesDeltaPaise: summaryB.totalExpensesPaise - summaryA.totalExpensesPaise,
    expensesDeltaPercent: percentDelta(summaryA.totalExpensesPaise, summaryB.totalExpensesPaise),
    incomeDeltaPaise: summaryB.totalIncomePaise - summaryA.totalIncomePaise,
    categoryDeltas,
  };
}

export function getLargestCategoryChanges(
  transactions: Transaction[],
  monthA: string,
  monthB: string,
  limit = 5
) {
  const comparison = compareMonths(transactions, monthA, monthB);
  const increases = comparison.categoryDeltas.filter((c) => c.deltaPaise > 0).slice(0, limit);
  const decreases = comparison.categoryDeltas
    .filter((c) => c.deltaPaise < 0)
    .sort((a, b) => a.deltaPaise - b.deltaPaise)
    .slice(0, limit);
  return { increases, decreases };
}
