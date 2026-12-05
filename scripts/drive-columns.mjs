import { chromium } from "playwright";

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const context = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
const page = await context.newPage();

const errors = [];
page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
page.on("pageerror", (err) => errors.push(String(err)));

await page.goto("http://localhost:3000", { waitUntil: "networkidle" });
await page.setInputFiles('input[type="file"]', process.argv[2]);
await page.waitForSelector("text=Import preview", { timeout: 15000 });

const previewCard = await page.locator("text=Transactions").last().locator("../..").innerText();
console.log("IMPORT PREVIEW:", previewCard);

const warnings = await page.locator("text=/could not be parsed|don't match|Review before/").allInnerTexts();
console.log("WARNINGS:", warnings);

console.log("CONSOLE ERRORS:", JSON.stringify(errors));

await browser.close();
