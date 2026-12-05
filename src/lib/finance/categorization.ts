import type { Category, CategorySource } from "@/types/transaction";

export interface CategorizationResult {
  category: Category;
  subcategory?: string;
  source: CategorySource;
  needsReview: boolean;
  reviewReason?: string;
}

interface Rule {
  category: Category;
  test: (normalizedMerchant: string) => boolean;
}

function normalizeMerchant(name: string): string {
  return name
    .toLowerCase()
    .replace(/\bprivate limited\b|\bpvt ltd\b|\blimited\b|\bltd\b/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeMerchantName(name: string): string {
  return normalizeMerchant(name);
}

const includesAny = (text: string, keywords: string[]) =>
  keywords.some((k) => text.includes(k));

const EXPENSE_RULES: Rule[] = [
  {
    category: "Food & Dining",
    test: (m) =>
      includesAny(m, [
        "zomato", "swiggy", "restaurant", "cafe", "tea", "nashta", "dhaba",
        "food", "roll corner", "bakers", "fruits shop", "pan bhandar",
        "connaught plaza rest",
      ]),
  },
  {
    category: "Groceries",
    test: (m) =>
      includesAny(m, [
        "blinkit", "grocery", "kirana", "provision", "departmenta", "general store",
        "genaral store", "store 1", "singh store", "suraj provision",
      ]),
  },
  {
    category: "Shopping",
    test: (m) =>
      includesAny(m, ["zudio", "myntra", "nike", "collections", "ambika"]),
  },
  {
    category: "Transportation",
    test: (m) =>
      includesAny(m, [
        "auto centre", "petro", "fuel", "irctc", "ola", "uber", "transportation",
        "transport",
      ]),
  },
  {
    category: "Travel",
    test: (m) => includesAny(m, ["makemytrip", "oyela", "hotels and banquet", "hotel"]),
  },
  {
    category: "Personal Care",
    test: (m) => includesAny(m, ["saloon", "salon", "gym", "spa", "unisex"]),
  },
  {
    category: "Healthcare",
    test: (m) => includesAny(m, ["clinic", "medical", "pharmacy", "hospital"]),
  },
  {
    category: "Bills & Utilities",
    test: (m) =>
      includesAny(m, ["airtel", "vi prepaid", "electricity", "recharge", "sagar electricals", "o watar", "r o watar"]),
  },
  {
    category: "Subscriptions",
    test: (m) => includesAny(m, ["google play", "netflix", "prime video", "spotify", "hotstar"]),
  },
];

const TRANSFER_KEYWORDS = [
  "bank limited", "axis bank", "icici bank", "hdfc bank", "sbi", "credit card",
];

/** A bare numeric/code-like merchant name (e.g. "1768") usually indicates a
 * biller short-code or card payment rather than a named merchant. */
function looksLikeBillerCode(name: string): boolean {
  return /^\d{2,6}$/.test(name.trim());
}

export function categorizeExpense(rawMerchant: string): CategorizationResult {
  const normalized = normalizeMerchant(rawMerchant);

  if (includesAny(normalized, TRANSFER_KEYWORDS) || looksLikeBillerCode(rawMerchant)) {
    return {
      category: "Transfers",
      source: "rule",
      needsReview: true,
      reviewReason: "Looks like a bank/biller transfer rather than direct consumption; verify category.",
    };
  }

  for (const rule of EXPENSE_RULES) {
    if (rule.test(normalized)) {
      return { category: rule.category, source: "rule", needsReview: false };
    }
  }

  return {
    category: "Other",
    source: "rule",
    needsReview: true,
    reviewReason: "No merchant rule matched; manual categorization recommended.",
  };
}

export function categorizeIncome(rawCounterparty: string, isGpayReward: boolean): CategorizationResult {
  const normalized = normalizeMerchant(rawCounterparty);

  if (isGpayReward || includesAny(normalized, ["reward", "cashback"])) {
    return { category: "Other Income", source: "rule", needsReview: false };
  }
  if (includesAny(normalized, ["refund", "reversal"])) {
    return { category: "Refunds", source: "rule", needsReview: false };
  }
  if (includesAny(normalized, ["salary", "payroll"])) {
    return { category: "Salary", source: "rule", needsReview: false };
  }
  if (includesAny(normalized, ["interest"])) {
    return { category: "Interest", source: "rule", needsReview: false };
  }

  // Person-to-person incoming UPI payments default to "Received Money",
  // never "Salary" -- per product rule, salary must not be assumed.
  return {
    category: "Received Money",
    source: "rule",
    needsReview: true,
    reviewReason: "Incoming payment from an individual; confirm this isn't a self-transfer or reimbursement.",
  };
}
