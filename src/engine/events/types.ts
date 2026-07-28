// DomainEvent vocabulary: the shared language every engine system emits
// into and later systems / the notification UI read from (docs/
// ARCHITECTURE.md §6). Discriminated union, one member per phase's new
// event kinds — extend, don't restructure, when adding a phase.

import type { CyclePhase } from "@/engine/state/types";
import type { TransactionCategory } from "@/engine/finance/types";

export interface EconomyRateUpdatedEvent {
  type: "economy.rateUpdated";
  day: number;
  inflationRate: number;
  interestRate: number;
  unemploymentRate: number;
}

export interface EconomyCyclePhaseChangedEvent {
  type: "economy.cyclePhaseChanged";
  day: number;
  from: CyclePhase;
  to: CyclePhase;
}

/** The financial ledger's atomic record — persisted 1:1, unlike most
 *  events (see docs/ARCHITECTURE.md §6 on which events are durable). */
export interface FinanceTransactionRecordedEvent {
  type: "finance.transactionRecorded";
  day: number;
  companyId: string;
  category: TransactionCategory;
  amount: number;
  cashImpact: number;
  memo: string;
}

export interface FinanceLoanTakenEvent {
  type: "finance.loanTaken";
  day: number;
  companyId: string;
  loanId: string;
  principal: number;
  annualRate: number;
  termDays: number;
}

export interface FinanceLoanPaidOffEvent {
  type: "finance.loanPaidOff";
  day: number;
  companyId: string;
  loanId: string;
}

export interface FinanceEquipmentPurchasedEvent {
  type: "finance.equipmentPurchased";
  day: number;
  companyId: string;
  assetId: string;
  name: string;
  cost: number;
}

/** Emitted the day cash first crosses below zero. Bankruptcy/legal
 *  consequences aren't modeled yet (later economy/risk phase) — this is
 *  just the signal for the UI to warn the player. */
export interface FinanceCashNegativeEvent {
  type: "finance.cashNegative";
  day: number;
  companyId: string;
  cash: number;
}

export type DomainEvent =
  | EconomyRateUpdatedEvent
  | EconomyCyclePhaseChangedEvent
  | FinanceTransactionRecordedEvent
  | FinanceLoanTakenEvent
  | FinanceLoanPaidOffEvent
  | FinanceEquipmentPurchasedEvent
  | FinanceCashNegativeEvent;
