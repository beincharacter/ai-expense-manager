import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { readFileSync, writeFileSync } from "fs";
import { allLines } from "../src/lib/pdf/__tests__/fixtures/gpay-nov-2026";
import { splitIntoBlocks, parseBlock } from "../src/lib/pdf/parse-transactions";

/**
 * Renders the same fixture transactions as a genuine 3-column table
 * (date/time | details | amount sharing a row, like the real Google Pay
 * PDF) instead of one field per line, to catch bugs that only show up
 * with that column layout.
 */
async function main() {
  const blocks = splitIntoBlocks(allLines).map(parseBlock);

  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const fontBytes = readFileSync("/System/Library/Fonts/Supplemental/Arial Unicode.ttf");
  const font = await doc.embedFont(fontBytes, { subset: false });

  const fontSize = 9;
  const rowHeight = 14;
  const pageHeight = 842;
  const pageWidth = 595;
  const marginTop = 40;
  const marginBottom = 40;
  const colDate = 40;
  const colDetails = 150;
  const colAmount = 480;

  let page = doc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - marginTop;

  const draw = (text: string, x: number) => {
    page.drawText(text, { x, y, size: fontSize, font, color: rgb(0, 0, 0) });
  };
  const newRow = () => {
    y -= rowHeight;
    if (y < marginBottom) {
      page = doc.addPage([pageWidth, pageHeight]);
      y = pageHeight - marginTop;
    }
  };

  draw("9780029130, beincharacter@gmail.com", colDate);
  newRow();
  draw("Transaction statement period", colDate);
  draw("Sent", colDetails);
  draw("Received", colAmount);
  newRow();
  draw("01 November 2026 - 30 November 2026", colDate);
  draw("₹61,725.05", colDetails);
  draw("₹11,002", colAmount);
  newRow();
  draw("Date & time", colDate);
  draw("Transaction details", colDetails);
  draw("Amount", colAmount);
  newRow();

  for (const b of blocks) {
    // Row 1: date | merchant line | amount (all same row, like the real PDF)
    draw(`${new Date(b.date! + "T00:00:00Z").getUTCDate().toString().padStart(2, "0")} ${
      ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][new Date(b.date! + "T00:00:00Z").getUTCMonth()]
    }, ${new Date(b.date! + "T00:00:00Z").getUTCFullYear()}`, colDate);
    draw(`${b.direction} ${b.counterparty}`, colDetails);
    draw(`₹${b.amountText}`, colAmount);
    newRow();

    // Row 2: time | UPI id
    const [h, m] = b.time!.split(":").map(Number);
    const meridiem = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    draw(`${h12}:${m.toString().padStart(2, "0")} ${meridiem}`, colDate);
    draw(`UPI Transaction ID: ${b.transactionId}`, colDetails);
    newRow();

    // Row 3: payment method (+ delegated suffix). Incoming payments render
    // as "Paid to <bank>" in the real statement; outgoing as "Paid by <bank>".
    const verb = b.direction === "Received from" ? "Paid to" : "Paid by";
    const suffix = b.delegatedFor ? ` | Paid for ${b.delegatedFor} with UPI Circle` : "";
    draw(`${verb} ${b.paymentMethod}${suffix}`, colDetails);
    newRow();
  }

  const bytes = await doc.save();
  const outPath = process.argv[2] ?? "test-statement-columns.pdf";
  writeFileSync(outPath, bytes);
  console.log("Wrote", outPath, "with", blocks.length, "transactions");
}

main();
