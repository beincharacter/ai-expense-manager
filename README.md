# SpendSense — AI Expense Intelligence

Local-first personal finance dashboard that turns Google Pay PDF statements into
categorized spending insights. Nothing leaves your browser except the minimal
aggregates sent to the AI assistant (see Module 4 in the PRD).

## Getting started

```bash
npm install
npm run dev
```

Open http://localhost:3000, upload a Google Pay transaction statement PDF, and
confirm the import preview.

## AI assistant

The "Ask AI" panel and the structured prompt it builds need a Gemini API key
on the server:

```bash
# .env.local
GOOGLE_GENERATIVE_AI_API_KEY=...
```

Without it, deterministic "AI Insights" cards (which don't call an LLM) still
work; only the free-text assistant is disabled, with a clear message shown in
the UI.

## Tests

```bash
npx vitest run
```

Covers the PDF parsing pipeline end-to-end against a real (redacted)
statement's text layer — including an exact reconciliation check against the
statement's own reported Sent/Received totals — plus the financial
calculation functions.

## Architecture

- `src/lib/pdf/` — text extraction (pdf.js), line-to-transaction block
  parsing, and totals reconciliation.
- `src/lib/finance/` — deterministic categorization, monthly/category
  aggregation, month comparisons, recurring-payment detection.
- `src/lib/storage/db.ts` — IndexedDB (Dexie) persistence; nothing server-side.
- `src/lib/ai/` — deterministic insight generation, the tool functions the
  assistant is grounded in, and the `/api/ai` prompt/schema.
- `scripts/generate-test-pdf.ts` — regenerates the synthetic test PDF used for
  manual/browser smoke testing from the same fixture data the unit tests use.

See `../PRD/20261205-2203.md` for the full product requirements.
# ai-expense-manager
# ai-expense-manager
