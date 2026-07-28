import { describe, expect, it } from "vitest";
import { generateReview, ratingFromSatisfaction } from "@/engine/market/reviews";
import { createRng } from "@/engine/rng/seededRng";

describe("ratingFromSatisfaction", () => {
  it("maps satisfaction tiers to the expected star rating", () => {
    expect(ratingFromSatisfaction(95)).toBe(5);
    expect(ratingFromSatisfaction(85)).toBe(5);
    expect(ratingFromSatisfaction(70)).toBe(4);
    expect(ratingFromSatisfaction(50)).toBe(3);
    expect(ratingFromSatisfaction(30)).toBe(2);
    expect(ratingFromSatisfaction(10)).toBe(1);
    expect(ratingFromSatisfaction(0)).toBe(1);
    expect(ratingFromSatisfaction(100)).toBe(5);
  });

  it("is monotonically non-decreasing in satisfaction", () => {
    let prevRating = ratingFromSatisfaction(0);
    for (let s = 1; s <= 100; s++) {
      const rating = ratingFromSatisfaction(s);
      expect(rating).toBeGreaterThanOrEqual(prevRating);
      prevRating = rating;
    }
  });
});

describe("generateReview", () => {
  it("produces a review with a matching rating/text/author", () => {
    const rng = createRng("review-test");
    const review = generateReview(90, rng);
    expect(review.rating).toBe(5);
    expect(review.text.length).toBeGreaterThan(0);
    expect(review.authorName.trim().length).toBeGreaterThan(0);
  });

  it("is deterministic for a given rng stream", () => {
    const reviewA = generateReview(50, createRng("same-seed"));
    const reviewB = generateReview(50, createRng("same-seed"));
    expect(reviewA).toEqual(reviewB);
  });

  it("low satisfaction never produces a 5-star review", () => {
    const rng = createRng("low-satisfaction-test");
    for (let i = 0; i < 50; i++) {
      const review = generateReview(5, rng);
      expect(review.rating).toBeLessThanOrEqual(1);
    }
  });
});
