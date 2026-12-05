"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import type { Transaction } from "@/types/transaction";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from "@/types/transaction";
import { formatINR } from "@/lib/finance/calculations";
import { deleteTransaction, updateTransaction } from "@/lib/storage/db";
import { cn } from "@/lib/utils";

type SortKey = "date" | "amount";

export function TransactionTable({ transactions }: { transactions: Transaction[] }) {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "income" | "expense">("all");
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const allCategories = useMemo(() => {
    const set = new Set(transactions.map((t) => t.category));
    return [...set].sort();
  }, [transactions]);

  const filtered = useMemo(() => {
    let list = transactions;
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (t) =>
          t.description.toLowerCase().includes(q) ||
          t.merchant?.toLowerCase().includes(q) ||
          t.recipient?.toLowerCase().includes(q)
      );
    }
    if (categoryFilter !== "all") list = list.filter((t) => t.category === categoryFilter);
    if (typeFilter !== "all") list = list.filter((t) => t.type === typeFilter);

    const sorted = [...list].sort((a, b) => {
      const dir = sortDir === "asc" ? 1 : -1;
      if (sortKey === "date") return a.transactionDate.localeCompare(b.transactionDate) * dir;
      return (a.amount - b.amount) * dir;
    });
    return sorted;
  }, [transactions, search, categoryFilter, typeFilter, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search description or merchant…"
          className="flex-1 min-w-[200px] rounded-md border border-neutral-200 px-3 py-1.5 text-sm placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        />
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-md border border-neutral-200 px-2 py-1.5 text-sm text-neutral-700 transition-colors duration-150 hover:border-neutral-300"
        >
          <option value="all">All categories</option>
          {allCategories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
          className="rounded-md border border-neutral-200 px-2 py-1.5 text-sm text-neutral-700 transition-colors duration-150 hover:border-neutral-300"
        >
          <option value="all">All types</option>
          <option value="expense">Expense</option>
          <option value="income">Income</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-lg border border-neutral-200">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50 text-left text-xs text-neutral-500">
              <Th onClick={() => toggleSort("date")} active={sortKey === "date"} dir={sortDir}>
                Date
              </Th>
              <th className="px-3 py-2 font-medium">Description</th>
              <th className="px-3 py-2 font-medium">Merchant / Recipient</th>
              <th className="px-3 py-2 font-medium">Category</th>
              <Th onClick={() => toggleSort("amount")} active={sortKey === "amount"} dir={sortDir} align="right">
                Amount
              </Th>
              <th className="px-3 py-2 font-medium">Type</th>
              <th className="px-3 py-2 font-medium" />
            </tr>
          </thead>
          <tbody>
            {filtered.map((t) => (
              <TransactionRow key={t.id} transaction={t} />
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-neutral-400">
                  No transactions match your filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Th({
  children,
  onClick,
  active,
  dir,
  align,
}: {
  children: React.ReactNode;
  onClick: () => void;
  active: boolean;
  dir: "asc" | "desc";
  align?: "right";
}) {
  return (
    <th
      onClick={onClick}
      className={cn(
        "px-3 py-2 font-medium cursor-pointer select-none hover:text-neutral-700",
        align === "right" && "text-right"
      )}
    >
      {children} {active ? (dir === "asc" ? "↑" : "↓") : ""}
    </th>
  );
}

function TransactionRow({ transaction }: { transaction: Transaction }) {
  const [editing, setEditing] = useState(false);
  const categories = transaction.type === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;

  return (
    <tr className="border-b border-neutral-100 last:border-0 transition-colors duration-150 hover:bg-neutral-50">
      <td className="px-3 py-2 whitespace-nowrap text-neutral-600">
        {new Date(transaction.transactionDate).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })}
      </td>
      <td className="px-3 py-2 max-w-[220px] truncate text-neutral-800">{transaction.description}</td>
      <td className="px-3 py-2 text-neutral-600">{transaction.merchant ?? transaction.recipient ?? "—"}</td>
      <td className="px-3 py-2">
        {editing ? (
          <select
            autoFocus
            defaultValue={transaction.category}
            onBlur={() => setEditing(false)}
            onChange={async (e) => {
              await updateTransaction(transaction.id, { category: e.target.value as Transaction["category"] });
              setEditing(false);
            }}
            className="rounded border border-neutral-200 px-1.5 py-1 text-xs"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        ) : (
          <button
            onClick={() => setEditing(true)}
            className={cn(
              "press-feedback inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium transition-colors duration-150",
              transaction.needsReview
                ? "bg-amber-50 text-amber-700 hover:bg-amber-100"
                : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
            )}
            title={transaction.reviewReason}
          >
            {transaction.category}
            {transaction.needsReview && " ⚠"}
          </button>
        )}
      </td>
      <td
        className={cn(
          "px-3 py-2 text-right tabular-nums font-medium",
          transaction.type === "income" ? "text-emerald-600" : "text-neutral-800"
        )}
      >
        {transaction.type === "income" ? "+" : "−"}
        {formatINR(transaction.amount)}
      </td>
      <td className="px-3 py-2 text-neutral-500 capitalize">{transaction.type}</td>
      <td className="px-3 py-2 text-right">
        <button
          onClick={() => {
            deleteTransaction(transaction.id);
            toast("Transaction deleted");
          }}
          className="press-feedback text-neutral-300 hover:text-red-500 text-xs transition-colors duration-150"
          title="Delete transaction"
        >
          ✕
        </button>
      </td>
    </tr>
  );
}
