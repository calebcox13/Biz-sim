// Tick orchestrator (docs/ARCHITECTURE.md §5). One in-game day = one call
// to `tick()`, which runs every system in a fixed declared order, threading
// state and the cumulative event list through each. Adding a system to the
// simulation means adding one entry to SYSTEMS at the right position —
// systems earlier in the list never see events from systems later in it.

import { createRng } from "@/engine/rng/seededRng";
import type { DomainEvent } from "@/engine/events/types";
import type { GameState } from "@/engine/state/types";
import { economySystem } from "@/engine/systems/economySystem";
import { employeeSystem } from "@/engine/systems/employeeSystem";
import { financeSystem } from "@/engine/systems/financeSystem";
import { salesSystem } from "@/engine/systems/salesSystem";
import type { System, TickContext } from "@/engine/systems/types";

const SYSTEMS: readonly System[] = [economySystem, employeeSystem, salesSystem, financeSystem];

export interface TickResult {
  state: GameState;
  events: DomainEvent[];
}

export function tick(state: GameState): TickResult {
  const rng = createRng(state.rngState);
  const ctx: TickContext = { day: state.day + 1 };

  let workingState: GameState = { ...state, day: ctx.day };
  let events: DomainEvent[] = [];

  for (const system of SYSTEMS) {
    const result = system(workingState, ctx, rng, events);
    workingState = result.state;
    events = events.concat(result.events);
  }

  workingState = { ...workingState, rngState: rng.getState() };
  return { state: workingState, events };
}

export function advanceDays(state: GameState, days: number): TickResult {
  let current = state;
  const allEvents: DomainEvent[] = [];
  for (let i = 0; i < days; i++) {
    const result = tick(current);
    current = result.state;
    allEvents.push(...result.events);
  }
  return { state: current, events: allEvents };
}
