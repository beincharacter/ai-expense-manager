import type { ExtractionResult, ParsedTransactionBlock, Transaction } from "@/types/transaction";
import { extractTextFromPdf } from "./extract-text";
import { buildStatementMeta, parseAllBlocks, parseAmountToPaise } from "./parse-transactions";
import { reconcile } from "./validate-transactions";
import { categorizeExpense, categorizeIncome } from "@/lib/finance/categorization";

async function hashFile(data: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function blockToTransaction(
  block: ParsedTransactionBlock,
  statementId: string
): Transaction | null {
  if (!block.date || !block.direction || !block.counterparty || !block.amountText) {
    return null;
  }

  const amountPaise = parseAmountToPaise(block.amountText);
  if (Number.isNaN(amountPaise)) return null;

  const isIncome = block.direction === "Received from";
  const type: Transaction["type"] = isIncome ? "income" : "expense";

  const isGpayReward = /google pay rewards/i.test(block.counterparty);

  const categorization = isIncome
    ? categorizeIncome(block.counterparty, isGpayReward)
    : categorizeExpense(block.counterparty);

  const isoDate = block.time ? `${block.date}T${block.time}` : `${block.date}T00:00:00`;

  const idSource = block.transactionId ?? `${block.date}-${block.counterparty}-${block.amountText}`;

  return {
    id: `gpay_${idSource}`,
    transactionDate: isoDate,
    description: `${block.direction} ${block.counterparty}`,
    amount: amountPaise,
    type,
    category: categorization.category,
    subcategory: categorization.subcategory,
    merchant: !isIncome ? block.counterparty : undefined,
    recipient: isIncome ? block.counterparty : undefined,
    transactionReference: block.transactionId,
    paymentMethod: block.paymentMethod,
    source: "google_pay_pdf",
    isRecurring: false,
    needsReview: categorization.needsReview || block.errors.length > 0,
    reviewReason: categorization.reviewReason ?? (block.errors.length > 0 ? block.errors.join(", ") : undefined),
    categorySource: categorization.source,
    isDelegatedPayment: Boolean(block.delegatedFor),
    delegatedFor: block.delegatedFor,
    statementId,
    createdAt: new Date().toISOString(),
  };
}

export async function processStatementFile(file: File): Promise<ExtractionResult> {
  const buffer = await file.arrayBuffer();
  const fileHash = await hashFile(buffer);

  let raw;
  try {
    raw = await extractTextFromPdf(buffer.slice(0));
  } catch (err) {
    if (err instanceof Error && err.message === "PASSWORD_PROTECTED") {
      return emptyResultWithIssue(file.name, fileHash, {
        reason: "password_protected",
        message: "This PDF is password-protected. Remove the password and re-upload.",
      });
    }
    throw err;
  }

  if (raw.isLikelyScanned) {
    return emptyResultWithIssue(file.name, fileHash, {
      reason: "scanned_pdf",
      message:
        "This PDF appears to contain scanned images rather than selectable text. Scanned statements are not supported in this version.",
    });
  }

  const { blocks, headerInfo } = parseAllBlocks(raw);
  const statement = buildStatementMeta(file.name, fileHash, headerInfo);

  if (blocks.length === 0) {
    return emptyResultWithIssue(file.name, fileHash, {
      reason: "no_transactions",
      message: "No transaction records were found in this statement.",
    }, statement);
  }

  const transactions: Transaction[] = [];
  const failedBlocks: ParsedTransactionBlock[] = [];
  for (const b of blocks) {
    const t = blockToTransaction(b, statement.id);
    if (t) {
      transactions.push(t);
    } else {
      failedBlocks.push(b);
    }
  }

  const warnings: string[] = [];
  if (failedBlocks.length > 0) {
    warnings.push(
      `${failedBlocks.length} of ${blocks.length} detected record(s) could not be parsed and were excluded. Review the source PDF.`
    );
  }

  const reconciliation = reconcile({
    transactions,
    blocks,
    statedSentPaise: statement.statedSentPaise,
    statedReceivedPaise: statement.statedReceivedPaise,
  });

  if (!reconciliation.sentMatches) {
    warnings.push(
      `Computed total sent (₹${(reconciliation.computedSentPaise / 100).toFixed(2)}) does not match the statement's reported total (₹${((statement.statedSentPaise ?? 0) / 100).toFixed(2)}).`
    );
  }
  if (!reconciliation.receivedMatches) {
    warnings.push(
      `Computed total received (₹${(reconciliation.computedReceivedPaise / 100).toFixed(2)}) does not match the statement's reported total (₹${((statement.statedReceivedPaise ?? 0) / 100).toFixed(2)}).`
    );
  }

  return { statement, transactions, blocks, reconciliation, warnings, failedBlocks };
}

function emptyResultWithIssue(
  fileName: string,
  fileHash: string,
  unsupported: NonNullable<ExtractionResult["unsupported"]>,
  statement?: ExtractionResult["statement"]
): ExtractionResult {
  return {
    statement: statement ?? {
      id: fileHash,
      fileName,
      fileHash,
      importedAt: new Date().toISOString(),
    },
    transactions: [],
    blocks: [],
    reconciliation: {
      computedSentPaise: 0,
      computedReceivedPaise: 0,
      sentMatches: true,
      receivedMatches: true,
      recordsRequiringReview: 0,
    },
    warnings: [],
    failedBlocks: [],
    unsupported,
  };
}
