// DomainEvent vocabulary: the shared language every engine system emits
// into and later systems / the notification UI read from (docs/
// ARCHITECTURE.md §6). Discriminated union, one member per phase's new
// event kinds — extend, don't restructure, when adding a phase.

import type { CyclePhase } from "@/engine/state/types";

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

export type DomainEvent = EconomyRateUpdatedEvent | EconomyCyclePhaseChangedEvent;
