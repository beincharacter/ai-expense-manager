import type { ExtractionResult, ParsedTransactionBlock, Transaction } from "@/types/transaction";

export function sumByType(transactions: Transaction[], type: "income" | "expense"): number {
  return transactions
    .filter((t) => t.type === type)
    .reduce((sum, t) => sum + t.amount, 0);
}

export interface ReconciliationInput {
  transactions: Transaction[];
  blocks: ParsedTransactionBlock[];
  statedSentPaise?: number;
  statedReceivedPaise?: number;
}

/** Allows for sub-paisa float noise and the PDF's own rounding of the header totals. */
const TOLERANCE_PAISE = 2;

export function reconcile(input: ReconciliationInput): ExtractionResult["reconciliation"] {
  const computedSentPaise = sumByType(input.transactions, "expense");
  const computedReceivedPaise = sumByType(input.transactions, "income");

  const sentMatches =
    input.statedSentPaise === undefined ||
    Math.abs(computedSentPaise - input.statedSentPaise) <= TOLERANCE_PAISE;

  const receivedMatches =
    input.statedReceivedPaise === undefined ||
    Math.abs(computedReceivedPaise - input.statedReceivedPaise) <= TOLERANCE_PAISE;

  const recordsRequiringReview =
    input.transactions.filter((t) => t.needsReview).length +
    input.blocks.filter((b) => b.errors.length > 0).length;

  return {
    computedSentPaise,
    computedReceivedPaise,
    statedSentPaise: input.statedSentPaise,
    statedReceivedPaise: input.statedReceivedPaise,
    sentMatches,
    receivedMatches,
    recordsRequiringReview,
  };
}

export function findDuplicateReferences(transactions: Transaction[]): string[] {
  const seen = new Map<string, number>();
  for (const t of transactions) {
    if (!t.transactionReference) continue;
    seen.set(t.transactionReference, (seen.get(t.transactionReference) ?? 0) + 1);
  }
  return [...seen.entries()].filter(([, count]) => count > 1).map(([ref]) => ref);
}
