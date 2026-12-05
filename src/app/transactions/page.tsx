"use client";

import { useAppData } from "@/components/shared/app-data-context";
import { TransactionTable } from "@/components/transactions/transaction-table";

export default function TransactionsPage() {
  const { transactions, isLoading } = useAppData();

  if (isLoading) return <p className="text-sm text-neutral-400">Loading…</p>;

  return (
    <div className="space-y-4">
      <h1 className="animate-enter text-lg font-semibold text-neutral-900">Transactions</h1>
      <div className="animate-enter" style={{ animationDelay: "30ms" }}>
        <TransactionTable transactions={transactions} />
      </div>
    </div>
  );
}
