import type { ParsedTransactionBlock, StatementMeta } from "@/types/transaction";
import type { RawExtraction } from "./extract-text";

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;

const DATE_LINE_RE = /^(\d{2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec),?\s*(\d{4})$/;
const TIME_LINE_RE = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i;
const DIRECTION_RE = /^(Paid to|Received from)\s+(.+)$/;
const UPI_ID_RE = /^UPI Transaction ID:\s*([0-9]+)$/i;
const PAYMENT_METHOD_RE = /^(Paid by|Paid to)\s+(.+)$/;
const DELEGATED_RE = /\|\s*Paid for\s+(.+?)\s+with UPI Circle\s*$/i;
const AMOUNT_RE = /^₹\s?([0-9][0-9,]*(?:\.\d{1,2})?)$/;

const BOILERPLATE_PATTERNS: RegExp[] = [
  /^Transaction statement$/i,
  /^Note: This statement reflects/i,
  /^received\.?\s*Any payments transactions/i,
  /^Page \d+ of \d+$/i,
  /^Date & time$/i,
  /^Transaction details$/i,
  /^Amount$/i,
  /^Powered by$/i,
  /^UPI$/i,
  /^\d{7,}\s*,\s*\S+@\S+/, // repeated account id/email header line
];

function isBoilerplate(line: string): boolean {
  return BOILERPLATE_PATTERNS.some((re) => re.test(line.trim()));
}

export function parseAmountToPaise(amountText: string): number {
  const cleaned = amountText.replace(/,/g, "");
  const value = parseFloat(cleaned);
  if (Number.isNaN(value)) return NaN;
  return Math.round(value * 100);
}

function monthToIndex(month: string): number {
  return MONTHS.indexOf(month as (typeof MONTHS)[number]);
}

function to24Hour(hour: number, meridiem: string): number {
  const m = meridiem.toUpperCase();
  if (m === "AM") return hour === 12 ? 0 : hour;
  return hour === 12 ? 12 : hour + 12;
}

export interface StatementHeaderInfo {
  accountLabel?: string;
  periodStart?: string;
  periodEnd?: string;
  statedSentPaise?: number;
  statedReceivedPaise?: number;
}

/** Scans the full line stream (usually found on page 1) for the summary block. */
/**
 * The summary block (period / Sent / Received) renders as a multi-column
 * row in the real statement: labels share one row, their values share the
 * next. That means "the line right after the label" is not reliable -- it
 * may be the next column's label instead. Everything here scans forward
 * within the summary section (bounded by the transaction table header)
 * for the next line of the right *shape*, rather than assuming a fixed
 * offset from the label.
 */
export function extractStatementHeader(allLines: string[]): StatementHeaderInfo {
  const info: StatementHeaderInfo = {};

  const accountLineIdx = allLines.findIndex((l) => /,\s*\S+@\S+/.test(l));
  if (accountLineIdx !== -1) info.accountLabel = allLines[accountLineIdx];

  const tableHeaderIdx = allLines.findIndex((l) => /^Date & time$/i.test(l.trim()));
  const summaryEnd = tableHeaderIdx !== -1 ? tableHeaderIdx : allLines.length;
  const summary = allLines.slice(0, summaryEnd);

  const periodIdx = summary.findIndex((l) => /^Transaction statement period$/i.test(l.trim()));
  if (periodIdx !== -1) {
    const rangeLine = summary
      .slice(periodIdx + 1)
      .find((l) => /\d{2}\s+\w+\s+\d{4}\s*-\s*\d{2}\s+\w+\s+\d{4}/.test(l));
    const m = rangeLine?.match(/(\d{2}\s+\w+\s+\d{4})\s*-\s*(\d{2}\s+\w+\s+\d{4})/);
    if (m) {
      info.periodStart = parseLongDate(m[1]);
      info.periodEnd = parseLongDate(m[2]);
    }
  }

  const sentIdx = summary.findIndex((l) => l.trim() === "Sent");
  const amountsAfterLabels = summary
    .slice(sentIdx !== -1 ? sentIdx : 0)
    .filter((l) => AMOUNT_RE.test(l));

  // Column order is consistent (Sent left, Received right) in both the
  // label row and the value row, so the first two amounts after "Sent" are
  // Sent's then Received's, regardless of how the rows were split.
  if (amountsAfterLabels[0]) {
    const amt = amountsAfterLabels[0].match(AMOUNT_RE);
    if (amt) info.statedSentPaise = parseAmountToPaise(amt[1]);
  }
  if (amountsAfterLabels[1]) {
    const amt = amountsAfterLabels[1].match(AMOUNT_RE);
    if (amt) info.statedReceivedPaise = parseAmountToPaise(amt[1]);
  }

  return info;
}

function parseLongDate(text: string): string | undefined {
  const m = text.match(/(\d{2})\s+(\w+)\s+(\d{4})/);
  if (!m) return undefined;
  const monthShort = m[2].slice(0, 3);
  const monthIdx = monthToIndex(monthShort);
  if (monthIdx === -1) return undefined;
  const day = parseInt(m[1], 10);
  const year = parseInt(m[3], 10);
  return new Date(Date.UTC(year, monthIdx, day)).toISOString();
}

export function splitIntoBlocks(allLines: string[]): ParsedTransactionBlock[] {
  const meaningful = allLines.filter((l) => !isBoilerplate(l));

  const blocks: ParsedTransactionBlock[] = [];
  let current: string[] | null = null;

  for (const line of meaningful) {
    if (DATE_LINE_RE.test(line)) {
      if (current && current.length > 0) {
        blocks.push({ rawLines: current, errors: [] });
      }
      current = [line];
    } else if (current) {
      current.push(line);
    }
    // Lines before the first date line (summary block, headers) are ignored here;
    // they are handled by extractStatementHeader separately.
  }
  if (current && current.length > 0) {
    blocks.push({ rawLines: current, errors: [] });
  }

  return blocks;
}

export function parseBlock(block: ParsedTransactionBlock): ParsedTransactionBlock {
  const lines = block.rawLines;
  const errors: string[] = [];

  const dateLine = lines[0];
  const dateMatch = dateLine?.match(DATE_LINE_RE);
  if (!dateMatch) errors.push("missing_or_invalid_date");

  let date: string | undefined;
  if (dateMatch) {
    const day = parseInt(dateMatch[1], 10);
    const monthIdx = monthToIndex(dateMatch[2] as (typeof MONTHS)[number]);
    const year = parseInt(dateMatch[3], 10);
    if (monthIdx !== -1) {
      date = `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    } else {
      errors.push("unrecognized_month");
    }
  }

  const timeLine = lines.find((l) => TIME_LINE_RE.test(l));
  const timeMatch = timeLine?.match(TIME_LINE_RE);
  let time: string | undefined;
  if (timeMatch) {
    const hour = to24Hour(parseInt(timeMatch[1], 10), timeMatch[3]);
    time = `${String(hour).padStart(2, "0")}:${timeMatch[2]}:00`;
  } else {
    errors.push("missing_or_invalid_time");
  }

  const directionLine = lines.find((l) => DIRECTION_RE.test(l));
  const directionMatch = directionLine?.match(DIRECTION_RE);
  let direction: "Paid to" | "Received from" | undefined;
  let counterparty: string | undefined;
  if (directionMatch) {
    direction = directionMatch[1] as "Paid to" | "Received from";
    counterparty = directionMatch[2].trim();
  } else {
    errors.push("missing_direction_or_counterparty");
  }

  const upiLine = lines.find((l) => UPI_ID_RE.test(l));
  const upiMatch = upiLine?.match(UPI_ID_RE);
  const transactionId = upiMatch?.[1];
  if (!transactionId) errors.push("missing_transaction_id");

  // The payment-method line is the *second* occurrence of a "Paid to|Paid by"
  // shaped line in the block (the direction line is the first). Searching
  // after the UPI id line avoids confusing it with the direction line.
  const upiIndex = upiLine ? lines.indexOf(upiLine) : -1;
  const methodLine = upiIndex !== -1
    ? lines.slice(upiIndex + 1).find((l) => PAYMENT_METHOD_RE.test(l))
    : undefined;
  const methodMatch = methodLine?.match(PAYMENT_METHOD_RE);
  const paymentMethod = methodMatch?.[2]?.replace(DELEGATED_RE, "").trim();
  const delegatedMatch = methodLine?.match(DELEGATED_RE);
  const delegatedFor = delegatedMatch?.[1]?.trim();
  if (!methodLine) errors.push("missing_payment_method");

  const amountLine = [...lines].reverse().find((l) => AMOUNT_RE.test(l));
  const amountMatch = amountLine?.match(AMOUNT_RE);
  const amountText = amountMatch?.[1];
  if (!amountText) errors.push("missing_or_invalid_amount");

  return {
    rawLines: lines,
    date,
    time,
    direction,
    counterparty,
    transactionId,
    paymentMethod,
    delegatedFor,
    amountText,
    errors,
  };
}

export function parseAllBlocks(extraction: RawExtraction): {
  blocks: ParsedTransactionBlock[];
  headerInfo: StatementHeaderInfo;
} {
  const allLines = extraction.pages.flatMap((p) => p.lines);
  const headerInfo = extractStatementHeader(allLines);
  const rawBlocks = splitIntoBlocks(allLines);
  const blocks = rawBlocks.map(parseBlock);
  return { blocks, headerInfo };
}

export function buildStatementMeta(
  fileName: string,
  fileHash: string,
  headerInfo: StatementHeaderInfo
): StatementMeta {
  return {
    id: fileHash,
    accountLabel: headerInfo.accountLabel,
    periodStart: headerInfo.periodStart,
    periodEnd: headerInfo.periodEnd,
    statedSentPaise: headerInfo.statedSentPaise,
    statedReceivedPaise: headerInfo.statedReceivedPaise,
    fileName,
    fileHash,
    importedAt: new Date().toISOString(),
  };
}
