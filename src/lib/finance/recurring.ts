import type { Transaction } from "@/types/transaction";
import { normalizeMerchantName } from "./categorization";
import { monthKey } from "./calculations";

export interface RecurringGroup {
  merchant: string;
  occurrences: Transaction[];
  averageAmountPaise: number;
  monthsSeen: string[];
  likelySubscription: boolean;
}

const AMOUNT_TOLERANCE_RATIO = 0.05; // 5% variance still counts as "the same" recurring amount

/**
 * Detects recurring payments as: the same normalized merchant, a similar
 * amount each time (small variance allowed for things like prepaid top-ups),
 * appearing in at least two distinct calendar months.
 */
export function detectRecurringTransactions(transactions: Transaction[]): RecurringGroup[] {
  const expenseTx = transactions.filter((t) => t.type === "expense" && t.merchant);

  const byMerchant = new Map<string, Transaction[]>();
  for (const t of expenseTx) {
    const key = normalizeMerchantName(t.merchant!);
    const list = byMerchant.get(key) ?? [];
    list.push(t);
    byMerchant.set(key, list);
  }

  const groups: RecurringGroup[] = [];

  for (const [, occurrences] of byMerchant) {
    if (occurrences.length < 2) continue;

    const months = new Set(occurrences.map((t) => monthKey(t.transactionDate)));
    if (months.size < 2) continue;

    const avg = occurrences.reduce((s, t) => s + t.amount, 0) / occurrences.length;
    const amountsConsistent = occurrences.every(
      (t) => Math.abs(t.amount - avg) / avg <= AMOUNT_TOLERANCE_RATIO
    );
    if (!amountsConsistent) continue;

    groups.push({
      merchant: occurrences[0].merchant!,
      occurrences: occurrences.sort((a, b) => a.transactionDate.localeCompare(b.transactionDate)),
      averageAmountPaise: Math.round(avg),
      monthsSeen: [...months].sort(),
      likelySubscription: occurrences.length >= 2 && amountsConsistent,
    });
  }

  return groups.sort((a, b) => b.occurrences.length - a.occurrences.length);
}

export function markRecurringTransactionIds(transactions: Transaction[]): Set<string> {
  const groups = detectRecurringTransactions(transactions);
  const ids = new Set<string>();
  for (const g of groups) {
    for (const t of g.occurrences) ids.add(t.id);
  }
  return ids;
}
