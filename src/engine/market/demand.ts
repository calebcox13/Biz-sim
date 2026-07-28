// Demand/utility model (docs/ARCHITECTURE.md §11 Phase 4). Pure, testable
// functions — SalesSystem is the only caller, and it supplies the RNG so
// this stays deterministic-given-seed like everything else in the engine.

import { clamp } from "@/engine/lib/math";
import type { Employee } from "@/engine/state/types";
import type { SeededRng } from "@/engine/rng/seededRng";
import { BASE_ADDRESSABLE_POPULATION, segmentReferencePrice, type CustomerSegment } from "@/engine/market/segments";

/** A company with no employees still operates at a modest baseline —
 *  the owner doing the work themselves. */
const SOLO_FOUNDER_QUALITY = 40;
const SOLO_FOUNDER_CAPACITY = 6;
const PER_EMPLOYEE_CAPACITY = 5;
/** Conversion probability at "neutral" utility (fairly priced, average
 *  quality, average reputation) — roughly what fraction of a segment's
 *  daily shoppers choose to buy from a lone company with no competition
 *  to lose share to yet (Phase 6 adds real competitors). */
const BASE_CONVERSION_RATE = 0.12;
const MAX_CONVERSION_RATE = 0.6;

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

/** 20 (unskilled solo work) .. 100 (expert, reliable team). No employees
 *  falls back to a flat founder-operated baseline. */
export function computeCompanyQuality(employees: readonly Employee[]): number {
  const active = employees.filter((e) => e.status === "active");
  if (active.length === 0) return SOLO_FOUNDER_QUALITY;

  const avgSkill = active.reduce((sum, e) => sum + e.skill, 0) / active.length;
  const avgReliability = active.reduce((sum, e) => sum + e.reliability, 0) / active.length;
  return clamp(20 + avgSkill * 0.65 + avgReliability * 0.15, 0, 100);
}

/** How many customers a company can serve in a day. */
export function computeCapacity(employees: readonly Employee[]): number {
  const activeCount = employees.filter((e) => e.status === "active").length;
  return SOLO_FOUNDER_CAPACITY + activeCount * PER_EMPLOYEE_CAPACITY;
}

/**
 * Probability a given segment's shopper buys from this company today,
 * driven by price (relative to what the segment considers normal),
 * quality, and brand reputation — each weighted by how much that segment
 * cares (priceSensitivity/qualitySensitivity).
 */
export function computeConversionProbability(
  price: number,
  quality: number,
  brandReputation: number,
  segment: CustomerSegment,
  referencePriceForSegment: number,
): number {
  const priceRatio = price / referencePriceForSegment;
  const priceTerm = -segment.priceSensitivity * (priceRatio - 1) * 3;
  const qualityTerm = segment.qualitySensitivity * ((quality - 50) / 50) * 2;
  const reputationTerm = ((brandReputation - 50) / 50) * 0.5;
  const utility = priceTerm + qualityTerm + reputationTerm;
  return clamp(BASE_CONVERSION_RATE * 2 * sigmoid(utility * 1.5), 0, MAX_CONVERSION_RATE);
}

/**
 * How happy a segment's customer is (0..100) with the price paid and
 * quality received. Related to but distinct from conversion probability:
 * a customer decides to buy based on expected utility, then satisfaction
 * reflects whether the experience matched that — feeding reputation drift
 * and review generation in SalesSystem.
 */
export function computeSatisfaction(
  price: number,
  quality: number,
  segment: CustomerSegment,
  referencePriceForSegment: number,
): number {
  const priceRatio = price / referencePriceForSegment;
  const priceTerm = -segment.priceSensitivity * (priceRatio - 1) * 25;
  const qualityTerm = segment.qualitySensitivity * (quality - 50) * 0.6;
  return clamp(60 + priceTerm + qualityTerm, 0, 100);
}

export interface SegmentDemandEstimate {
  segmentId: string;
  conversionProbability: number;
  potentialShoppers: number;
  expectedCustomers: number;
}

/** One segment's expected daily customers, with day-to-day noise so
 *  demand isn't perfectly smooth (consistent with EconomySystem's use of
 *  gaussian noise on top of deterministic drift). */
export function estimateSegmentDemand(
  segment: CustomerSegment,
  industryReferencePrice: number,
  companyPrice: number,
  quality: number,
  brandReputation: number,
  rng: SeededRng,
): SegmentDemandEstimate {
  const referencePriceForSegment = segmentReferencePrice(segment, industryReferencePrice);
  const conversionProbability = computeConversionProbability(
    companyPrice,
    quality,
    brandReputation,
    segment,
    referencePriceForSegment,
  );
  const potentialShoppers =
    BASE_ADDRESSABLE_POPULATION * segment.populationShare * segment.dailyShoppingRate;
  const noise = rng.nextRange(0.85, 1.15);

  return {
    segmentId: segment.id,
    conversionProbability,
    potentialShoppers,
    expectedCustomers: potentialShoppers * conversionProbability * noise,
  };
}
