import Dexie, { type Table } from "dexie";
import type { StatementMeta, Transaction } from "@/types/transaction";

export class SpendSenseDB extends Dexie {
  transactions!: Table<Transaction, string>;
  statements!: Table<StatementMeta, string>;

  constructor() {
    super("spendsense");
    this.version(1).stores({
      transactions: "id, statementId, transactionDate, type, category, merchant",
      statements: "id, fileHash, importedAt",
    });
  }
}

export const db = new SpendSenseDB();

export async function isStatementAlreadyImported(fileHash: string): Promise<boolean> {
  const existing = await db.statements.get(fileHash);
  return existing !== undefined;
}

export async function saveStatementImport(
  statement: StatementMeta,
  transactions: Transaction[]
): Promise<void> {
  await db.transaction("rw", db.statements, db.transactions, async () => {
    await db.statements.put(statement);
    await db.transactions.bulkPut(transactions);
  });
}

export async function deleteStatement(statementId: string): Promise<void> {
  await db.transaction("rw", db.statements, db.transactions, async () => {
    await db.transactions.where("statementId").equals(statementId).delete();
    await db.statements.delete(statementId);
  });
}

export async function deleteTransaction(id: string): Promise<void> {
  await db.transactions.delete(id);
}

export async function updateTransaction(
  id: string,
  changes: Partial<Pick<Transaction, "category" | "merchant" | "needsReview" | "isRecurring">>
): Promise<void> {
  await db.transactions.update(id, { ...changes, categorySource: "manual" });
}

export async function clearAllData(): Promise<void> {
  await db.transaction("rw", db.statements, db.transactions, async () => {
    await db.transactions.clear();
    await db.statements.clear();
  });
}

export async function getAllTransactions(): Promise<Transaction[]> {
  return db.transactions.orderBy("transactionDate").toArray();
}

export async function getAllStatements(): Promise<StatementMeta[]> {
  return db.statements.orderBy("importedAt").toArray();
}
