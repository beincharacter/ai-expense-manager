import { describe, expect, it } from "vitest";
import {
  allLines,
  EXPECTED_RECEIVED_PAISE,
  EXPECTED_SENT_PAISE,
  EXPECTED_TRANSACTION_COUNT,
} from "./fixtures/gpay-nov-2026";
import { extractStatementHeader, parseAllBlocks, parseAmountToPaise, splitIntoBlocks, parseBlock } from "../parse-transactions";
import { reconcile, findDuplicateReferences } from "../validate-transactions";
import type { RawExtraction } from "../extract-text";
import { categorizeExpense, categorizeIncome } from "@/lib/finance/categorization";
import type { Transaction } from "@/types/transaction";

function buildExtraction(): RawExtraction {
  return {
    numPages: 9,
    isLikelyScanned: false,
    pages: [{ pageNumber: 1, lines: allLines }],
  };
}

describe("parseAmountToPaise", () => {
  it("handles plain integers", () => {
    expect(parseAmountToPaise("500")).toBe(50000);
  });
  it("handles comma thousands separators", () => {
    expect(parseAmountToPaise("61,725.05")).toBe(6172505);
  });
  it("handles decimals without commas", () => {
    expect(parseAmountToPaise("171.44")).toBe(17144);
  });
});

describe("extractStatementHeader", () => {
  it("recovers the account label, period and stated totals", () => {
    const header = extractStatementHeader(allLines);
    expect(header.accountLabel).toContain("beincharacter@gmail.com");
    expect(header.statedSentPaise).toBe(EXPECTED_SENT_PAISE);
    expect(header.statedReceivedPaise).toBe(EXPECTED_RECEIVED_PAISE);
    expect(header.periodStart).toBeDefined();
    expect(header.periodEnd).toBeDefined();
  });
});

describe("splitIntoBlocks", () => {
  it("produces exactly one block per transaction and strips boilerplate", () => {
    const blocks = splitIntoBlocks(allLines);
    expect(blocks.length).toBe(EXPECTED_TRANSACTION_COUNT);
    for (const block of blocks) {
      expect(block.rawLines.some((l) => /^Transaction statement$/.test(l))).toBe(false);
      expect(block.rawLines.some((l) => /^Page \d+ of \d+$/.test(l))).toBe(false);
    }
  });
});

describe("parseBlock", () => {
  it("parses a plain outgoing payment block", () => {
    const blocks = splitIntoBlocks(allLines);
    const parsed = parseBlock(blocks[0]);
    expect(parsed.date).toBe("2026-11-01");
    expect(parsed.time).toBe("07:49:00");
    expect(parsed.direction).toBe("Paid to");
    expect(parsed.counterparty).toBe("Afsar Khan");
    expect(parsed.transactionId).toBe("667151951296");
    expect(parsed.paymentMethod).toBe("ICICI Bank 0617");
    expect(parsed.amountText).toBe("500");
    expect(parsed.errors).toHaveLength(0);
  });

  it("separates the UPI Circle delegated-payment suffix from the payment method", () => {
    const blocks = splitIntoBlocks(allLines);
    const delegated = blocks.find((b) =>
      b.rawLines.some((l) => l.includes("Paid for Drishti Sharma with UPI Circle"))
    );
    expect(delegated).toBeDefined();
    const parsed = parseBlock(delegated!);
    expect(parsed.paymentMethod).toBe("ICICI Bank 0617");
    expect(parsed.delegatedFor).toBe("Drishti Sharma");
  });

  it("parses an incoming 'Received from' block", () => {
    const blocks = splitIntoBlocks(allLines);
    const received = blocks.find((b) => b.rawLines[2] === "Received from Drishti Sharma");
    expect(received).toBeDefined();
    const parsed = parseBlock(received!);
    expect(parsed.direction).toBe("Received from");
    expect(parsed.counterparty).toBe("Drishti Sharma");
    expect(parsed.amountText).toBe("11,000");
  });
});

describe("parseAllBlocks end-to-end reconciliation", () => {
  it("every one of the 85 known transactions parses with no errors", () => {
    const { blocks } = parseAllBlocks(buildExtraction());
    const withErrors = blocks.filter((b) => b.errors.length > 0);
    expect(withErrors).toEqual([]);
    expect(blocks.length).toBe(EXPECTED_TRANSACTION_COUNT);
  });

  it("computed Sent/Received totals reconcile exactly with the statement header", () => {
    const { blocks, headerInfo } = parseAllBlocks(buildExtraction());

    const transactions: Transaction[] = blocks.map((b) => {
      const isIncome = b.direction === "Received from";
      const amount = parseAmountToPaise(b.amountText!);
      const cat = isIncome
        ? categorizeIncome(b.counterparty!, /google pay rewards/i.test(b.counterparty!))
        : categorizeExpense(b.counterparty!);
      return {
        id: `gpay_${b.transactionId}`,
        transactionDate: `${b.date}T${b.time}`,
        description: `${b.direction} ${b.counterparty}`,
        amount,
        type: isIncome ? "income" : "expense",
        category: cat.category,
        source: "google_pay_pdf",
        isRecurring: false,
        needsReview: cat.needsReview,
        categorySource: cat.source,
        statementId: "test",
        createdAt: new Date().toISOString(),
      };
    });

    const reconciliation = reconcile({
      transactions,
      blocks,
      statedSentPaise: headerInfo.statedSentPaise,
      statedReceivedPaise: headerInfo.statedReceivedPaise,
    });

    expect(reconciliation.computedSentPaise).toBe(EXPECTED_SENT_PAISE);
    expect(reconciliation.computedReceivedPaise).toBe(EXPECTED_RECEIVED_PAISE);
    expect(reconciliation.sentMatches).toBe(true);
    expect(reconciliation.receivedMatches).toBe(true);
  });

  it("detects no duplicate transaction references in a clean statement", () => {
    const { blocks } = parseAllBlocks(buildExtraction());
    const transactions: Transaction[] = blocks.map((b) => ({
      id: `gpay_${b.transactionId}`,
      transactionDate: `${b.date}T${b.time}`,
      description: "",
      amount: parseAmountToPaise(b.amountText!),
      type: b.direction === "Received from" ? "income" : "expense",
      category: "Other",
      source: "google_pay_pdf",
      isRecurring: false,
      needsReview: false,
      categorySource: "rule",
      transactionReference: b.transactionId,
      statementId: "test",
      createdAt: new Date().toISOString(),
    }));
    expect(findDuplicateReferences(transactions)).toEqual([]);
  });
});

describe("categorization rules on real merchant names", () => {
  it("flags bank/biller-like merchants as Transfers requiring review", () => {
    expect(categorizeExpense("AXIS BANK LIMITED").category).toBe("Transfers");
    expect(categorizeExpense("AXIS BANK LIMITED").needsReview).toBe(true);
    expect(categorizeExpense("1768").category).toBe("Transfers");
  });

  it("categorizes known food/grocery/transport merchants", () => {
    expect(categorizeExpense("PANDIT TEA AND NASHTA C").category).toBe("Food & Dining");
    expect(categorizeExpense("BLINKIT COMMERCE PRIVATE LIMITED").category).toBe("Groceries");
    expect(categorizeExpense("Sunil Auto Centre").category).toBe("Transportation");
    expect(categorizeExpense("GYM IGNITE").category).toBe("Personal Care");
  });

  it("never assumes an incoming person-to-person payment is Salary", () => {
    const result = categorizeIncome("Drishti Sharma", false);
    expect(result.category).not.toBe("Salary");
    expect(result.category).toBe("Received Money");
    expect(result.needsReview).toBe(true);
  });

  it("classifies Google Pay rewards as Other Income, not Salary", () => {
    const result = categorizeIncome("Google Pay rewards", true);
    expect(result.category).toBe("Other Income");
    expect(result.needsReview).toBe(false);
  });
});
