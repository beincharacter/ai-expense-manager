"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/storage/db";
import { getMonthsWithData } from "@/lib/finance/calculations";
import type { Transaction } from "@/types/transaction";

interface AppDataContextValue {
  transactions: Transaction[];
  isLoading: boolean;
  months: string[];
  selectedMonth: string | null;
  setSelectedMonth: (month: string) => void;
  statementCount: number;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

export function AppDataProvider({ children }: { children: ReactNode }) {
  const transactions = useLiveQuery(() => db.transactions.orderBy("transactionDate").toArray(), []);
  const statementCount = useLiveQuery(() => db.statements.count(), []) ?? 0;
  const [selectedMonth, setSelectedMonthState] = useState<string | null>(null);

  const months = useMemo(() => getMonthsWithData(transactions ?? []), [transactions]);

  const effectiveMonth = selectedMonth && months.includes(selectedMonth)
    ? selectedMonth
    : months[months.length - 1] ?? null;

  const value: AppDataContextValue = {
    transactions: transactions ?? [],
    isLoading: transactions === undefined,
    months,
    selectedMonth: effectiveMonth,
    setSelectedMonth: setSelectedMonthState,
    statementCount,
  };

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error("useAppData must be used within AppDataProvider");
  return ctx;
}
