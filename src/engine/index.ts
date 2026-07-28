// Public engine API surface — the only module the server layer should
// import from. Internal system/data modules are implementation detail.

export type { GameState, EconomyState, Company, CyclePhase } from "@/engine/state/types";
export type { DomainEvent } from "@/engine/events/types";
export { createInitialState } from "@/engine/state/createInitialState";
export type { NewGameOptions } from "@/engine/state/createInitialState";
export { tick, advanceDays } from "@/engine/pipeline";
export type { TickResult } from "@/engine/pipeline";
export { createRng } from "@/engine/rng/seededRng";
export type { SeededRng } from "@/engine/rng/seededRng";
