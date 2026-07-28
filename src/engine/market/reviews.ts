// Reviews / word-of-mouth (docs/ARCHITECTURE.md §11 Phase 4). Flavor text
// is data-driven (a phrase pool per rating tier) rather than hardcoded
// into SalesSystem, so extending the pool later doesn't touch system
// logic — same pattern as the event catalog described in the architecture
// doc's extensibility section.

import { generatePersonName } from "@/engine/lib/names";
import type { SeededRng } from "@/engine/rng/seededRng";

export type ReviewRating = 1 | 2 | 3 | 4 | 5;

export interface GeneratedReview {
  authorName: string;
  rating: ReviewRating;
  text: string;
}

/** Maps a 0..100 satisfaction score to a 1-5 star rating. */
export function ratingFromSatisfaction(satisfaction: number): ReviewRating {
  if (satisfaction >= 85) return 5;
  if (satisfaction >= 65) return 4;
  if (satisfaction >= 45) return 3;
  if (satisfaction >= 25) return 2;
  return 1;
}

const REVIEW_PHRASES: Record<ReviewRating, readonly string[]> = {
  5: [
    "Absolutely fantastic experience, will be back.",
    "Best in the area, hands down.",
    "Exceeded every expectation.",
    "Worth every penny — real professionals.",
  ],
  4: [
    "Really solid experience overall.",
    "Good value, would recommend.",
    "Happy with the result, minor nitpicks only.",
    "Reliable and professional.",
  ],
  3: [
    "It was fine, nothing special.",
    "Did the job, but nothing stood out.",
    "Average experience for the price.",
    "Some things could be better.",
  ],
  2: [
    "Not great — expected more for the price.",
    "A few things went wrong.",
    "Disappointing compared to what I hoped for.",
    "Wouldn't rush back.",
  ],
  1: [
    "Would not recommend.",
    "Very disappointed with the experience.",
    "Overpriced for what you actually get.",
    "Had real problems with this one.",
  ],
};

/** Builds a full review — author, rating, and matching flavor text — from
 *  a 0..100 satisfaction score. Called by SalesSystem when a fulfilled
 *  sale happens to result in a review being posted. */
export function generateReview(satisfaction: number, rng: SeededRng): GeneratedReview {
  const rating = ratingFromSatisfaction(satisfaction);
  return {
    authorName: generatePersonName(rng),
    rating,
    text: rng.pick(REVIEW_PHRASES[rating]),
  };
}
