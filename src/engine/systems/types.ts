import type { GameState } from "@/engine/state/types";
import type { DomainEvent } from "@/engine/events/types";
import type { SeededRng } from "@/engine/rng/seededRng";

/** The day being produced by the current tick (state.day was the prior day). */
export interface TickContext {
  day: number;
}

export interface SystemResult {
  state: GameState;
  events: DomainEvent[];
}

/**
 * One stage of the daily tick pipeline (docs/ARCHITECTURE.md §5). Pure
 * function: same (state, ctx, rng draws, eventsSoFar) in ⇒ same result out.
 * `eventsSoFar` is every event emitted earlier in *this* tick, so later
 * systems can react to what happened earlier the same day.
 */
export type System = (
  state: GameState,
  ctx: TickContext,
  rng: SeededRng,
  eventsSoFar: readonly DomainEvent[],
) => SystemResult;
