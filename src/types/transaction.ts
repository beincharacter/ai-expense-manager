export type TransactionType = "income" | "expense";

export type CategorySource = "rule" | "ai" | "manual";

export const EXPENSE_CATEGORIES = [
  "Food & Dining",
  "Groceries",
  "Shopping",
  "Transportation",
  "Entertainment",
  "Bills & Utilities",
  "Rent & Housing",
  "Healthcare",
  "Education",
  "Travel",
  "Personal Care",
  "Subscriptions",
  "Transfers",
  "Other",
] as const;

export const INCOME_CATEGORIES = [
  "Salary",
  "Refunds",
  "Received Money",
  "Interest",
  "Other Income",
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export type IncomeCategory = (typeof INCOME_CATEGORIES)[number];
export type Category = ExpenseCategory | IncomeCategory;

export interface Transaction {
  id: string;
  transactionDate: string; // ISO 8601
  description: string;
  /** Amount in integer paise. Always positive; sign is derived from `type`. */
  amount: number;

  type: TransactionType;

  category: Category;
  subcategory?: string;

  merchant?: string;
  recipient?: string;

  transactionReference?: string;
  paymentMethod?: string;

  source: "google_pay_pdf";

  isRecurring: boolean;
  /** True when parsing was ambiguous or amounts/categories need human review. */
  needsReview: boolean;
  reviewReason?: string;

  categorySource: CategorySource;

  /** True when the counterparty line carried a "Paid for X with UPI Circle" delegation. */
  isDelegatedPayment?: boolean;
  delegatedFor?: string;

  statementId: string;

  createdAt: string;
}

export interface ParsedTransactionBlock {
  rawLines: string[];
  date?: string; // DD Mon, YYYY
  time?: string; // HH:MM AM/PM
  direction?: "Paid to" | "Received from";
  counterparty?: string;
  transactionId?: string;
  paymentMethod?: string;
  delegatedFor?: string;
  amountText?: string;
  errors: string[];
}

export interface StatementMeta {
  id: string;
  accountLabel?: string; // phone/email line
  periodStart?: string;
  periodEnd?: string;
  statedSentPaise?: number;
  statedReceivedPaise?: number;
  fileName: string;
  fileHash: string;
  importedAt: string;
}

export interface ExtractionResult {
  statement: StatementMeta;
  transactions: Transaction[];
  blocks: ParsedTransactionBlock[];
  reconciliation: {
    computedSentPaise: number;
    computedReceivedPaise: number;
    statedSentPaise?: number;
    statedReceivedPaise?: number;
    sentMatches: boolean;
    receivedMatches: boolean;
    recordsRequiringReview: number;
  };
  warnings: string[];
  failedBlocks: ParsedTransactionBlock[];
  unsupported?: {
    reason: "scanned_pdf" | "password_protected" | "no_transactions" | "unknown_format";
    message: string;
  };
}
