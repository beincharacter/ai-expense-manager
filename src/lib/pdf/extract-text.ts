import type { PDFDocumentProxy, TextItem } from "pdfjs-dist/types/src/display/api";

let workerConfigured = false;

async function getPdfJs() {
  const pdfjs = await import("pdfjs-dist");
  if (!workerConfigured) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url
    ).toString();
    workerConfigured = true;
  }
  return pdfjs;
}

export interface PageLines {
  pageNumber: number;
  lines: string[];
}

export interface RawExtraction {
  numPages: number;
  pages: PageLines[];
  isLikelyScanned: boolean;
}

/**
 * Orders text items into reading order (top-to-bottom rows, left-to-right
 * within a row) without merging items that share a row into one string.
 *
 * Google Pay's statement renders each transaction as a 3-column table row
 * (date/time | details | amount), so the date, merchant name and amount can
 * share the same y-position as separate text items. Joining same-row items
 * into one line -- as an earlier version of this function did -- mashes
 * those fields together and breaks every downstream regex. Keeping each
 * item as its own entry, but still correctly ordered, lets the block
 * parser match each field independently regardless of which column (or
 * row) it was drawn in.
 */
function groupItemsIntoLines(items: TextItem[]): string[] {
  const withPos = items
    .filter((it) => typeof it.str === "string" && it.str.trim().length > 0)
    .map((it) => ({
      str: it.str.replace(/\s+/g, " ").trim(),
      x: it.transform[4] as number,
      y: it.transform[5] as number,
    }))
    .filter((it) => it.str.length > 0);

  const rows: { y: number; parts: { x: number; str: string }[] }[] = [];
  const Y_TOLERANCE = 3;

  for (const item of withPos) {
    let row = rows.find((r) => Math.abs(r.y - item.y) <= Y_TOLERANCE);
    if (!row) {
      row = { y: item.y, parts: [] };
      rows.push(row);
    }
    row.parts.push({ x: item.x, str: item.str });
  }

  return rows
    .sort((a, b) => b.y - a.y) // Larger y = higher on the page in PDF coordinate space.
    .flatMap((r) => r.parts.sort((a, b) => a.x - b.x).map((p) => p.str));
}

export async function extractTextFromPdf(file: File | ArrayBuffer): Promise<RawExtraction> {
  const pdfjs = await getPdfJs();
  const data = file instanceof File ? await file.arrayBuffer() : file;

  let doc: PDFDocumentProxy;
  try {
    doc = await pdfjs.getDocument({ data: data.slice(0) }).promise;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    if (/password/i.test(message)) {
      throw new Error("PASSWORD_PROTECTED");
    }
    throw err;
  }

  const pages: PageLines[] = [];
  let totalTextLength = 0;

  for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
    const page = await doc.getPage(pageNum);
    const content = await page.getTextContent();
    const items = content.items as TextItem[];
    const lines = groupItemsIntoLines(items);
    totalTextLength += lines.join("").length;
    pages.push({ pageNumber: pageNum, lines });
  }

  // A page with selectable text but near-zero characters relative to its
  // page count strongly suggests a scanned/image-only PDF.
  const isLikelyScanned = doc.numPages > 0 && totalTextLength < doc.numPages * 20;

  return { numPages: doc.numPages, pages, isLikelyScanned };
}
