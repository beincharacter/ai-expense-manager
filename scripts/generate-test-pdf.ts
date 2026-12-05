import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { readFileSync, writeFileSync } from "fs";
import { allPages } from "../src/lib/pdf/__tests__/fixtures/gpay-nov-2026";

async function main() {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const fontBytes = readFileSync("/System/Library/Fonts/Supplemental/Arial Unicode.ttf");
  const font = await doc.embedFont(fontBytes, { subset: false });
  const fontSize = 9;
  const lineHeight = 14;
  const pageHeight = 842;
  const pageWidth = 595;
  const marginTop = 40;
  const marginLeft = 40;

  const marginBottom = 40;
  let page = doc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - marginTop;

  for (const pageLines of allPages) {
    for (const line of pageLines) {
      if (y < marginBottom) {
        page = doc.addPage([pageWidth, pageHeight]);
        y = pageHeight - marginTop;
      }
      page.drawText(line, {
        x: marginLeft,
        y,
        size: fontSize,
        font,
        color: rgb(0, 0, 0),
      });
      y -= lineHeight;
    }
  }

  const bytes = await doc.save();
  writeFileSync(process.argv[2] ?? "test-statement.pdf", bytes);
  console.log("Wrote", process.argv[2] ?? "test-statement.pdf");
}

main();
