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

export interface EmployeeHiredEvent {
  type: "employee.hired";
  day: number;
  companyId: string;
  employeeId: string;
  name: string;
  role: string;
  wage: number;
}

export interface EmployeeFiredEvent {
  type: "employee.fired";
  day: number;
  companyId: string;
  employeeId: string;
  name: string;
}

export interface EmployeeResignedEvent {
  type: "employee.resigned";
  day: number;
  companyId: string;
  employeeId: string;
  name: string;
}

export interface EmployeeMistakeMadeEvent {
  type: "employee.mistakeMade";
  day: number;
  companyId: string;
  employeeId: string;
  name: string;
  cost: number;
}

export interface EmployeeRaiseGivenEvent {
  type: "employee.raiseGiven";
  day: number;
  companyId: string;
  employeeId: string;
  newWage: number;
}

/** Signal-only: the employee is unhappy about pay and more likely to
 *  resign, but nothing changes automatically — the player decides whether
 *  to respond with a raise (docs/ARCHITECTURE.md §11 Phase 3 "negotiate
 *  raises"). No pending-request state is persisted. */
export interface EmployeeRaiseRequestedEvent {
  type: "employee.raiseRequested";
  day: number;
  companyId: string;
  employeeId: string;
  name: string;
}

export interface EmployeePromotedEvent {
  type: "employee.promoted";
  day: number;
  companyId: string;
  employeeId: string;
  newRole: string;
  newWage: number;
}

export interface EmployeeTrainedEvent {
  type: "employee.trained";
  day: number;
  companyId: string;
  employeeId: string;
  skillGain: number;
}

/** One day's demand/fulfillment snapshot for a company — returned to the
 *  client for charting (like economy.rateUpdated) but not persisted to
 *  EventLogEntry; too high-frequency, and buildIncomeStatement/the
 *  Transaction ledger already carry the durable revenue record. */
export interface SalesDaySummaryEvent {
  type: "sales.daySummary";
  day: number;
  companyId: string;
  demand: number;
  fulfilled: number;
  lostSales: number;
  quality: number;
  capacity: number;
  avgSatisfaction: number;
  revenue: number;
}

export interface SalesPriceChangedEvent {
  type: "sales.priceChanged";
  day: number;
  companyId: string;
  newPrice: number;
}

export interface SalesReviewPostedEvent {
  type: "sales.reviewPosted";
  day: number;
  companyId: string;
  authorName: string;
  rating: 1 | 2 | 3 | 4 | 5;
  text: string;
}

export type DomainEvent =
  | EconomyRateUpdatedEvent
  | EconomyCyclePhaseChangedEvent
  | FinanceTransactionRecordedEvent
  | FinanceLoanTakenEvent
  | FinanceLoanPaidOffEvent
  | FinanceEquipmentPurchasedEvent
  | FinanceCashNegativeEvent
  | EmployeeHiredEvent
  | EmployeeFiredEvent
  | EmployeeResignedEvent
  | EmployeeMistakeMadeEvent
  | EmployeeRaiseGivenEvent
  | EmployeeRaiseRequestedEvent
  | EmployeePromotedEvent
  | EmployeeTrainedEvent
  | SalesDaySummaryEvent
  | SalesPriceChangedEvent
  | SalesReviewPostedEvent;
