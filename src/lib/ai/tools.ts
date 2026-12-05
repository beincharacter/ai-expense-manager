import type { Transaction } from "@/types/transaction";
import {
  getCategoryBreakdown,
  getMonthlySummary,
  getMonthsWithData,
  getTopMerchants,
  monthLabel,
} from "@/lib/finance/calculations";
import { compareMonths } from "@/lib/finance/comparisons";
import { detectRecurringTransactions } from "@/lib/finance/recurring";
import { normalizeMerchantName } from "@/lib/finance/categorization";

/**
 * Deterministic, auditable operations the AI assistant can invoke. Every
 * function here only aggregates data that already exists in IndexedDB; none
 * of them call an LLM or invent numbers. The assistant never gets write
 * access or arbitrary query execution -- only this fixed, validated set.
 */

export function get_monthly_summary(transactions: Transaction[], month: string) {
  if (!getMonthsWithData(transactions).includes(month)) {
    return { error: `No imported data for ${month}.` };
  }
  return getMonthlySummary(transactions, month);
}

export function compare_months(transactions: Transaction[], month1: string, month2: string) {
  try {
    return compareMonths(transactions, month1, month2);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not compare months." };
  }
}

export function get_category_breakdown(transactions: Transaction[], month?: string) {
  return getCategoryBreakdown(transactions, month);
}

export function search_transactions(transactions: Transaction[], query: string, limit = 25) {
  const q = query.toLowerCase();
  return transactions
    .filter(
      (t) =>
        t.description.toLowerCase().includes(q) ||
        t.merchant?.toLowerCase().includes(q) ||
        t.recipient?.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
    )
    .slice(0, limit);
}

export function get_top_merchants(transactions: Transaction[], month?: string, limit = 10) {
  return getTopMerchants(transactions, month, limit);
}

export function get_recurring_transactions(transactions: Transaction[]) {
  return detectRecurringTransactions(transactions).map((g) => ({
    merchant: g.merchant,
    averageAmountPaise: g.averageAmountPaise,
    monthsSeen: g.monthsSeen,
    occurrenceCount: g.occurrences.length,
  }));
}

export function get_high_value_transactions(transactions: Transaction[], minAmountPaise: number) {
  return transactions
    .filter((t) => t.amount >= minAmountPaise)
    .sort((a, b) => b.amount - a.amount);
}

export function get_merchant_total(transactions: Transaction[], merchantQuery: string) {
  const normalizedQuery = normalizeMerchantName(merchantQuery);
  const matches = transactions.filter(
    (t) => t.merchant && normalizeMerchantName(t.merchant).includes(normalizedQuery)
  );
  const totalPaise = matches.reduce((s, t) => s + t.amount, 0);
  return { matches, totalPaise, transactionCount: matches.length };
}

export interface ToolContextBundle {
  availableMonths: string[];
  currentMonth: string | null;
  currentMonthSummary: ReturnType<typeof getMonthlySummary> | null;
  currentMonthCategoryBreakdown: ReturnType<typeof getCategoryBreakdown>;
  currentMonthTopMerchants: ReturnType<typeof getTopMerchants>;
  recurringTransactions: ReturnType<typeof get_recurring_transactions>;
  monthOverMonth: ReturnType<typeof compareMonths> | null;
  matchedTransactions: Transaction[];
}

/**
 * Builds the minimum context bundle to answer a free-text question: always
 * the current month's aggregates, plus a keyword search over transactions
 * so merchant/category-specific questions ("How much did I spend on
 * Swiggy?") have grounding data without shipping the full transaction
 * history to the model.
 */
export function buildToolContext(transactions: Transaction[], question: string, currentMonth: string | null): ToolContextBundle {
  const availableMonths = getMonthsWithData(transactions);
  const rawSummary = currentMonth ? get_monthly_summary(transactions, currentMonth) : null;
  const currentMonthSummary = rawSummary && !("error" in rawSummary) ? rawSummary : null;
  const currentMonthCategoryBreakdown = currentMonth ? get_category_breakdown(transactions, currentMonth) : [];
  const currentMonthTopMerchants = currentMonth ? get_top_merchants(transactions, currentMonth, 8) : [];
  const recurringTransactions = get_recurring_transactions(transactions);

  const monthIdx = currentMonth ? availableMonths.indexOf(currentMonth) : -1;
  const previousMonth = monthIdx > 0 ? availableMonths[monthIdx - 1] : null;
  const monthOverMonth =
    currentMonth && previousMonth ? compare_months(transactions, previousMonth, currentMonth) : null;

  const significantWords = question
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3);

  const matchedTransactions = significantWords
    .flatMap((w) => search_transactions(transactions, w, 10))
    .filter((t, i, arr) => arr.findIndex((o) => o.id === t.id) === i)
    .slice(0, 25);

  return {
    availableMonths: availableMonths.map((m) => `${m} (${monthLabel(m)})`),
    currentMonth,
    currentMonthSummary,
    currentMonthCategoryBreakdown,
    currentMonthTopMerchants,
    recurringTransactions,
    monthOverMonth: monthOverMonth && !("error" in monthOverMonth) ? monthOverMonth : null,
    matchedTransactions,
  };
}
