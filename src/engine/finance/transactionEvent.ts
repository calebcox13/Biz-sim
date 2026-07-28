import type { DomainEvent } from "@/engine/events/types";
import type { TransactionCategory } from "@/engine/finance/types";

/** Builds a finance.transactionRecorded event — the shared constructor
 *  every system that touches the ledger uses (FinanceSystem, SalesSystem). */
export function transactionEvent(
  day: number,
  companyId: string,
  category: TransactionCategory,
  amount: number,
  cashImpact: number,
  memo: string,
): DomainEvent {
  return { type: "finance.transactionRecorded", day, companyId, category, amount, cashImpact, memo };
}
