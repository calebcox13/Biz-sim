import type { DomainEvent } from "@/engine/events/types";
import type { GameState } from "@/engine/state/types";

/** Result shape shared by every player-initiated action (docs/
 *  ARCHITECTURE.md §11 Phase 2) — same (state, events) contract as a
 *  System, but applied on demand rather than once per tick. */
export interface ActionResult {
  state: GameState;
  events: DomainEvent[];
}
