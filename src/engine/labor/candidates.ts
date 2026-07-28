// Deterministic labor market (docs/ARCHITECTURE.md §11 Phase 3). Candidate
// generation is a pure function of the current GameState: it forks a new
// SeededRng from state.rngState but never writes the fork's advanced state
// back, so browsing candidates never mutates the save and the same day
// always shows the same applicants — "today's job market" is a stable,
// re-viewable snapshot that only changes once the day advances for real.

import { createRng } from "@/engine/rng/seededRng";
import { clamp } from "@/engine/lib/math";
import type { EconomyState, GameState, PersonalityArchetype } from "@/engine/state/types";
import type { SeededRng } from "@/engine/rng/seededRng";

export interface CandidateProfile {
  name: string;
  role: string;
  skill: number;
  personality: PersonalityArchetype;
  ambition: number;
  reliability: number;
  /** Daily wage this candidate expects to accept an offer — see
   *  engine/actions/hireEmployee.ts for the acceptance rule. */
  wageExpectation: number;
}

const PERSONALITIES: readonly PersonalityArchetype[] = [
  "diligent",
  "ambitious",
  "sociable",
  "steady",
  "restless",
];

const FIRST_NAMES = [
  "Alex", "Jordan", "Taylor", "Morgan", "Casey", "Riley", "Jamie", "Avery",
  "Quinn", "Drew", "Skyler", "Reese", "Sam", "Cameron", "Rowan", "Emerson",
  "Dana", "Elliot", "Harper", "Peyton",
];
const LAST_NAMES = [
  "Rivera", "Nguyen", "Patel", "Kowalski", "Johnson", "Okafor", "Silva",
  "Muller", "Kim", "Ivanov", "Haddad", "Larsen", "Costa", "Novak", "Singh",
  "Ferreira", "Brennan", "Sato", "Duarte", "Weber",
];

/** Reference: a mid-skill (50/100) candidate's expected daily wage when
 *  the labor market is at neutral tightness. Industry-specific wage
 *  scales arrive with Phase 11's IndustryDefinition. */
const BASE_DAILY_WAGE_AT_50_SKILL = 120;

/** Higher unemployment => looser labor market => lower wage expectations
 *  for the same skill; lower unemployment => tighter market => candidates
 *  hold out for more. One more "every variable interacts logically" link
 *  (docs/ARCHITECTURE.md §1). */
function laborMarketTightness(economy: EconomyState): number {
  return clamp(1 + (0.05 - economy.unemploymentRate) * 4, 0.7, 1.6);
}

function generateCandidate(rng: SeededRng, economy: EconomyState, role: string): CandidateProfile {
  const skill = clamp(rng.nextGaussian(50, 18), 5, 98);
  const personality = rng.pick(PERSONALITIES);
  const ambition = clamp(rng.nextGaussian(50, 20), 5, 98);
  const reliability = clamp(rng.nextGaussian(60, 18), 10, 99);

  const tightness = laborMarketTightness(economy);
  const wageExpectation = Math.round(
    BASE_DAILY_WAGE_AT_50_SKILL * (skill / 50) * tightness * rng.nextRange(0.9, 1.1) * 100,
  ) / 100;

  const name = `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`;

  return { name, role, skill, personality, ambition, reliability, wageExpectation };
}

export function generateCandidatePool(
  state: GameState,
  role: string,
  count: number,
): CandidateProfile[] {
  if (count < 1) throw new Error("generateCandidatePool: count must be >= 1");
  const rng = createRng(state.rngState);
  return Array.from({ length: count }, () => generateCandidate(rng, state.economy, role));
}
