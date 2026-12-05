import type { Transaction } from "@/types/transaction";

export function paiseToRupees(paise: number): number {
  return paise / 100;
}

export function formatINR(paise: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(paiseToRupees(paise));
}

export function monthKey(dateIso: string): string {
  return dateIso.slice(0, 7); // YYYY-MM
}

export function monthLabel(key: string): string {
  const [year, month] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Transactions that represent actual consumption, excluding transfers that
 * are not real spending per the product's categorization rules. */
export function isConsumptionExpense(t: Transaction): boolean {
  return t.type === "expense" && t.category !== "Transfers";
}

export interface MonthlySummary {
  month: string;
  totalExpensesPaise: number;
  totalIncomePaise: number;
  netCashFlowPaise: number;
  transactionCount: number;
  averageDailySpendPaise: number;
  highestExpense?: Transaction;
  mostExpensiveCategory?: { category: string; totalPaise: number };
}

export function getMonthsWithData(transactions: Transaction[]): string[] {
  const months = new Set(transactions.map((t) => monthKey(t.transactionDate)));
  return [...months].sort();
}

export function getMonthlySummary(transactions: Transaction[], month: string): MonthlySummary {
  const monthTx = transactions.filter((t) => monthKey(t.transactionDate) === month);
  const expenses = monthTx.filter(isConsumptionExpense);
  const income = monthTx.filter((t) => t.type === "income");

  const totalExpensesPaise = expenses.reduce((s, t) => s + t.amount, 0);
  const totalIncomePaise = income.reduce((s, t) => s + t.amount, 0);

  const daysInMonth = new Date(
    Number(month.slice(0, 4)),
    Number(month.slice(5, 7)),
    0
  ).getDate();

  const highestExpense = expenses.reduce<Transaction | undefined>(
    (max, t) => (!max || t.amount > max.amount ? t : max),
    undefined
  );

  const byCategory = new Map<string, number>();
  for (const t of expenses) {
    byCategory.set(t.category, (byCategory.get(t.category) ?? 0) + t.amount);
  }
  let mostExpensiveCategory: MonthlySummary["mostExpensiveCategory"];
  for (const [category, totalPaise] of byCategory) {
    if (!mostExpensiveCategory || totalPaise > mostExpensiveCategory.totalPaise) {
      mostExpensiveCategory = { category, totalPaise };
    }
  }

  return {
    month,
    totalExpensesPaise,
    totalIncomePaise,
    netCashFlowPaise: totalIncomePaise - totalExpensesPaise,
    transactionCount: monthTx.length,
    averageDailySpendPaise: Math.round(totalExpensesPaise / daysInMonth),
    highestExpense,
    mostExpensiveCategory,
  };
}

export interface CategoryBreakdownEntry {
  category: string;
  totalPaise: number;
  percentOfExpenses: number;
  transactionCount: number;
  averagePaise: number;
}

export function getCategoryBreakdown(transactions: Transaction[], month?: string): CategoryBreakdownEntry[] {
  const scoped = month
    ? transactions.filter((t) => monthKey(t.transactionDate) === month)
    : transactions;
  const expenses = scoped.filter(isConsumptionExpense);
  const totalPaise = expenses.reduce((s, t) => s + t.amount, 0);

  const grouped = new Map<string, Transaction[]>();
  for (const t of expenses) {
    const list = grouped.get(t.category) ?? [];
    list.push(t);
    grouped.set(t.category, list);
  }

  return [...grouped.entries()]
    .map(([category, txs]) => {
      const catTotal = txs.reduce((s, t) => s + t.amount, 0);
      return {
        category,
        totalPaise: catTotal,
        percentOfExpenses: totalPaise > 0 ? (catTotal / totalPaise) * 100 : 0,
        transactionCount: txs.length,
        averagePaise: Math.round(catTotal / txs.length),
      };
    })
    .sort((a, b) => b.totalPaise - a.totalPaise);
}

export interface MerchantTotal {
  merchant: string;
  totalPaise: number;
  transactionCount: number;
}

export function getTopMerchants(transactions: Transaction[], month?: string, limit = 10): MerchantTotal[] {
  const scoped = month
    ? transactions.filter((t) => monthKey(t.transactionDate) === month)
    : transactions;
  const expenses = scoped.filter(isConsumptionExpense).filter((t) => t.merchant);

  const grouped = new Map<string, { totalPaise: number; count: number }>();
  for (const t of expenses) {
    const key = t.merchant!;
    const entry = grouped.get(key) ?? { totalPaise: 0, count: 0 };
    entry.totalPaise += t.amount;
    entry.count += 1;
    grouped.set(key, entry);
  }

  return [...grouped.entries()]
    .map(([merchant, v]) => ({ merchant, totalPaise: v.totalPaise, transactionCount: v.count }))
    .sort((a, b) => b.totalPaise - a.totalPaise)
    .slice(0, limit);
}

export interface DailySpend {
  date: string; // YYYY-MM-DD
  totalPaise: number;
}

export function getDailySpending(transactions: Transaction[], month: string): DailySpend[] {
  const scoped = transactions.filter(
    (t) => monthKey(t.transactionDate) === month && isConsumptionExpense(t)
  );
  const byDay = new Map<string, number>();
  for (const t of scoped) {
    const day = t.transactionDate.slice(0, 10);
    byDay.set(day, (byDay.get(day) ?? 0) + t.amount);
  }
  return [...byDay.entries()]
    .map(([date, totalPaise]) => ({ date, totalPaise }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export interface MonthlyTrendPoint {
  month: string;
  totalExpensesPaise: number;
  totalIncomePaise: number;
}

export function getMonthlyTrend(transactions: Transaction[]): MonthlyTrendPoint[] {
  return getMonthsWithData(transactions).map((month) => {
    const s = getMonthlySummary(transactions, month);
    return { month, totalExpensesPaise: s.totalExpensesPaise, totalIncomePaise: s.totalIncomePaise };
  });
}
