"use client";

import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { processStatementFile } from "@/lib/pdf/process-statement";
import { isStatementAlreadyImported, saveStatementImport } from "@/lib/storage/db";
import { formatINR } from "@/lib/finance/calculations";
import type { ExtractionResult, ParsedTransactionBlock } from "@/types/transaction";
import { cn } from "@/lib/utils";

interface PendingImport {
  fileName: string;
  result: ExtractionResult;
  alreadyImported: boolean;
  confirmed: boolean;
}

export function UploadPanel({ onImported }: { onImported?: () => void }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<PendingImport[]>([]);
  const [processing, setProcessing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFiles = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setProcessing(true);
    const next: PendingImport[] = [];
    for (const file of Array.from(files)) {
      if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
        continue;
      }
      try {
        const result = await processStatementFile(file);
        const alreadyImported = await isStatementAlreadyImported(result.statement.fileHash);
        next.push({ fileName: file.name, result, alreadyImported, confirmed: false });
      } catch {
        next.push({
          fileName: file.name,
          result: {
            statement: {
              id: file.name,
              fileName: file.name,
              fileHash: file.name,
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
            unsupported: { reason: "unknown_format", message: "Could not read this file as a PDF." },
          },
          alreadyImported: false,
          confirmed: false,
        });
      }
    }
    setPending((prev) => [...prev, ...next]);
    setProcessing(false);
    setOpen(true);
  }, []);

  const confirmImport = useCallback(
    async (index: number) => {
      const item = pending[index];
      if (!item || item.alreadyImported || item.result.unsupported) return;
      await saveStatementImport(item.result.statement, item.result.transactions);
      setPending((prev) => prev.map((p, i) => (i === index ? { ...p, confirmed: true } : p)));
      onImported?.();
      toast.success(`Imported ${item.result.transactions.length} transactions`, {
        description: item.fileName,
      });
    },
    [pending, onImported]
  );

  const confirmAll = useCallback(async () => {
    const toImport = pending.filter((p) => !p.alreadyImported && !p.result.unsupported && !p.confirmed);
    if (toImport.length === 0) {
      toast("Nothing left to confirm");
      return;
    }
    for (let i = 0; i < pending.length; i++) {
      const item = pending[i];
      if (!item.alreadyImported && !item.result.unsupported && !item.confirmed) {
        await confirmImport(i);
      }
    }
  }, [pending, confirmImport]);

  return (
    <div className="relative">
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />
      <button
        onClick={() => inputRef.current?.click()}
        disabled={processing}
        className="press-feedback inline-flex items-center gap-2 rounded-md bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700 transition-colors duration-150 disabled:opacity-60"
      >
        {processing ? "Processing…" : "Upload PDF statement"}
      </button>

      {open && pending.length > 0 && (
        <div className="animate-panel-in absolute right-0 mt-2 w-[480px] max-w-[92vw] rounded-lg border border-neutral-200 bg-white shadow-lg p-4 z-20">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-neutral-900">Import preview</h3>
            <button
              onClick={() => setOpen(false)}
              className="press-feedback text-neutral-400 hover:text-neutral-600 text-sm transition-colors duration-150"
            >
              Close
            </button>
          </div>

          <div className="space-y-3 max-h-[60vh] overflow-y-auto">
            {pending.map((item, i) => (
              <ImportPreviewCard
                key={`${item.fileName}-${i}`}
                item={item}
                onConfirm={() => confirmImport(i)}
                index={i}
              />
            ))}
          </div>

          <div className="mt-3 pt-3 border-t border-neutral-100 flex justify-end gap-2">
            <button
              onClick={confirmAll}
              className="press-feedback rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-700 transition-colors duration-150"
            >
              Confirm all pending
            </button>
          </div>

          <p className="mt-3 text-[11px] leading-snug text-neutral-400">
            Original PDF files are processed locally in your browser and are never uploaded to a
            server. Only the extracted transaction data is stored on this device.
          </p>
        </div>
      )}
    </div>
  );
}

function ImportPreviewCard({
  item,
  onConfirm,
  index,
}: {
  item: PendingImport;
  onConfirm: () => void;
  index: number;
}) {
  const { result, alreadyImported, confirmed, fileName } = item;

  if (result.unsupported) {
    return (
      <div className="rounded-md border border-amber-200 bg-amber-50 p-3">
        <p className="text-xs font-medium text-amber-900">{fileName}</p>
        <p className="text-xs text-amber-700 mt-1">{result.unsupported.message}</p>
      </div>
    );
  }

  const { reconciliation } = result;
  const hasMismatch = !reconciliation.sentMatches || !reconciliation.receivedMatches;

  return (
    <div
      style={{ animationDelay: `${Math.min(index, 6) * 40}ms` }}
      className={cn(
        "animate-enter rounded-md border p-3 transition-colors duration-200",
        confirmed
          ? "border-emerald-200 bg-emerald-50"
          : alreadyImported
          ? "border-neutral-200 bg-neutral-50"
          : "border-neutral-200 bg-white"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-neutral-900 truncate">{fileName}</p>
        {confirmed && <span className="text-[11px] font-medium text-emerald-700">Imported</span>}
        {alreadyImported && !confirmed && (
          <span className="text-[11px] font-medium text-neutral-500">Already imported</span>
        )}
      </div>

      {result.statement.periodStart && result.statement.periodEnd && (
        <p className="text-[11px] text-neutral-500 mt-1">
          {new Date(result.statement.periodStart).toLocaleDateString("en-IN", { timeZone: "UTC" })} –{" "}
          {new Date(result.statement.periodEnd).toLocaleDateString("en-IN", { timeZone: "UTC" })}
        </p>
      )}

      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 mt-2 text-[11px]">
        <Stat label="Transactions" value={String(result.transactions.length)} />
        <Stat label="Needs review" value={String(reconciliation.recordsRequiringReview)} />
        <Stat label="Total debits" value={formatINR(reconciliation.computedSentPaise)} />
        <Stat label="Total credits" value={formatINR(reconciliation.computedReceivedPaise)} />
      </dl>

      {hasMismatch && (
        <p className="mt-2 text-[11px] text-red-600">
          Computed totals don&apos;t match the statement&apos;s reported totals. Review before
          importing.
        </p>
      )}

      {result.warnings.map((w, idx) => (
        <p key={idx} className="mt-1 text-[11px] text-amber-600">
          {w}
        </p>
      ))}

      {result.failedBlocks.length > 0 && <FailedBlocksTable blocks={result.failedBlocks} />}

      {!alreadyImported && !confirmed && (
        <button
          onClick={onConfirm}
          className="press-feedback mt-2 w-full rounded-md bg-indigo-600 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-indigo-700 transition-colors duration-150"
        >
          Confirm import
        </button>
      )}
    </div>
  );
}

const ERROR_LABELS: Record<string, string> = {
  missing_or_invalid_date: "Date missing or unrecognized",
  unrecognized_month: "Month name not recognized",
  missing_or_invalid_time: "Time missing or unrecognized",
  missing_direction_or_counterparty: "Paid to / Received from line missing",
  missing_transaction_id: "Transaction ID missing",
  missing_payment_method: "Payment method missing",
  missing_or_invalid_amount: "Amount missing or unrecognized",
};

function FailedBlocksTable({ blocks }: { blocks: ParsedTransactionBlock[] }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="mt-2 rounded-md border border-amber-200 bg-amber-50/60">
      <button
        onClick={() => setExpanded((v) => !v)}
        className="press-feedback flex w-full items-center justify-between px-2 py-1.5 text-[11px] font-medium text-amber-800"
      >
        <span>
          {blocks.length} record{blocks.length === 1 ? "" : "s"} could not be parsed
        </span>
        <span>{expanded ? "Hide" : "Show"}</span>
      </button>

      {expanded && (
        <div className="space-y-2 border-t border-amber-200 p-2">
          {blocks.map((block, idx) => (
            <div key={idx} className="rounded border border-amber-200 bg-white p-2">
              <p className="text-[11px] font-medium text-amber-700">
                {block.errors.map((e) => ERROR_LABELS[e] ?? e).join(", ") || "Unrecognized record"}
              </p>
              <pre className="mt-1 whitespace-pre-wrap break-words font-mono text-[10.5px] leading-snug text-neutral-700">
                {block.rawLines.join("\n")}
              </pre>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-neutral-400">{label}</dt>
      <dd className="font-medium text-neutral-700">{value}</dd>
    </div>
  );
}
