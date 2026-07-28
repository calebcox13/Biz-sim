// Shared name pool for anything that needs a flavor person-name — labor
// candidates, review authors, etc. — so it's defined once, not duplicated
// per caller.
import type { SeededRng } from "@/engine/rng/seededRng";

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

export function generatePersonName(rng: SeededRng): string {
  return `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`;
}
