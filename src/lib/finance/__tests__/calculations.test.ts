import { describe, expect, it } from "vitest";
import {
  getCategoryBreakdown,
  getMonthlySummary,
  getTopMerchants,
  isConsumptionExpense,
} from "../calculations";
import type { Transaction } from "@/types/transaction";

function tx(overrides: Partial<Transaction>): Transaction {
  return {
    id: Math.random().toString(),
    transactionDate: "2026-11-01T10:00:00",
    description: "test",
    amount: 10000,
    type: "expense",
    category: "Other",
    source: "google_pay_pdf",
    isRecurring: false,
    needsReview: false,
    categorySource: "rule",
    statementId: "s1",
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

describe("isConsumptionExpense", () => {
  it("excludes Transfers from consumption even though they are type expense", () => {
    const transfer = tx({ category: "Transfers" });
    expect(isConsumptionExpense(transfer)).toBe(false);
  });
  it("includes ordinary expense categories", () => {
    expect(isConsumptionExpense(tx({ category: "Food & Dining" }))).toBe(true);
  });
});

describe("getMonthlySummary", () => {
  it("excludes transfers from totals but still counts the transaction", () => {
    const txs = [
      tx({ category: "Food & Dining", amount: 20000 }),
      tx({ category: "Transfers", amount: 500000 }),
    ];
    const summary = getMonthlySummary(txs, "2026-11");
    expect(summary.totalExpensesPaise).toBe(20000);
    expect(summary.transactionCount).toBe(2);
  });

  it("computes net cash flow as income minus consumption expenses", () => {
    const txs = [
      tx({ type: "income", category: "Received Money", amount: 1000000 }),
      tx({ category: "Groceries", amount: 300000 }),
    ];
    const summary = getMonthlySummary(txs, "2026-11");
    expect(summary.netCashFlowPaise).toBe(700000);
  });
});

describe("getCategoryBreakdown", () => {
  it("percentages sum to ~100 across categories", () => {
    const txs = [
      tx({ category: "Food & Dining", amount: 30000 }),
      tx({ category: "Groceries", amount: 70000 }),
    ];
    const breakdown = getCategoryBreakdown(txs);
    const total = breakdown.reduce((s, c) => s + c.percentOfExpenses, 0);
    expect(total).toBeCloseTo(100, 5);
  });
});

describe("getTopMerchants", () => {
  it("aggregates by merchant and sorts descending", () => {
    const txs = [
      tx({ merchant: "Blinkit", amount: 10000 }),
      tx({ merchant: "Blinkit", amount: 5000 }),
      tx({ merchant: "Zudio", amount: 50000 }),
    ];
    const top = getTopMerchants(txs);
    expect(top[0].merchant).toBe("Zudio");
    expect(top[1].merchant).toBe("Blinkit");
    expect(top[1].totalPaise).toBe(15000);
    expect(top[1].transactionCount).toBe(2);
  });
});
