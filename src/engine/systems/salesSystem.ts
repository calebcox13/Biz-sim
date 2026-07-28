// SalesSystem: the first system that generates real revenue (docs/
// ARCHITECTURE.md §11 Phase 4). Combines what the original architecture
// doc's pipeline sketch called CustomerDemandSystem, SalesFulfillmentSystem,
// and a slice of ReputationSystem into one pass — there's no Marketing or
// Competitor system yet that needs to inject between demand computation and
// fulfillment, so splitting them now would be speculative. Marketing
// (Phase 5) will need to run *before* this system (to affect brand
// awareness going into demand calc); Competitors (Phase 6) will need demand
// split across companies instead of computed independently. Both are clean
// insertions at that point, not a rewrite of this one.
//
// Runs after EmployeeSystem (quality/capacity depend on the roster) and
// before FinanceSystem (so revenue/cogs land in eventsSoFar before tax is
// computed for the day).

import { driftToward } from "@/engine/lib/math";
import { getBaseCogsRatio, getReferencePrice } from "@/engine/data/industries";
import {
  computeCapacity,
  computeCompanyQuality,
  computeSatisfaction,
  estimateSegmentDemand,
} from "@/engine/market/demand";
import { generateReview } from "@/engine/market/reviews";
import { SEGMENT_ARCHETYPES, segmentReferencePrice } from "@/engine/market/segments";
import { transactionEvent } from "@/engine/finance/transactionEvent";
import type { DomainEvent } from "@/engine/events/types";
import type { Company } from "@/engine/state/types";
import type { System } from "@/engine/systems/types";

/** Chance any individual fulfilled sale results in a posted review. */
const REVIEW_CHANCE_PER_SALE = 0.08;
/** How quickly brand reputation drifts toward the day's average
 *  satisfaction — slow, so a single bad (or great) day doesn't swing it. */
const REPUTATION_DRIFT_RATE = 0.02;
const LOST_SALE_REPUTATION_PENALTY = 0.015;

export const salesSystem: System = (state, ctx, rng) => {
  const events: DomainEvent[] = [];

  const companies: Company[] = state.companies.map((company) => {
    const companyEmployees = state.employees.filter((e) => e.companyId === company.id);
    const quality = computeCompanyQuality(companyEmployees);
    const capacity = computeCapacity(companyEmployees);
    const industryReferencePrice = getReferencePrice(company.industryId);
    const cogsRatio = getBaseCogsRatio(company.industryId);

    let totalDemand = 0;
    let satisfactionWeightedSum = 0;

    for (const segment of SEGMENT_ARCHETYPES) {
      const estimate = estimateSegmentDemand(
        segment,
        industryReferencePrice,
        company.price,
        quality,
        company.brandReputation,
        rng,
      );
      totalDemand += estimate.expectedCustomers;

      const referencePriceForSegment = segmentReferencePrice(segment, industryReferencePrice);
      const satisfaction = computeSatisfaction(company.price, quality, segment, referencePriceForSegment);
      satisfactionWeightedSum += satisfaction * estimate.expectedCustomers;
    }

    const demand = Math.round(totalDemand);
    const avgSatisfaction = totalDemand > 0 ? satisfactionWeightedSum / totalDemand : 50;
    const fulfilled = Math.min(demand, capacity);
    const lostSales = Math.max(0, demand - capacity);

    let cash = company.cash;
    let retainedEarnings = company.retainedEarnings;
    let brandReputation = company.brandReputation;
    let revenue = 0;

    if (fulfilled > 0) {
      revenue = fulfilled * company.price;
      cash += revenue;
      retainedEarnings += revenue;
      events.push(
        transactionEvent(
          ctx.day,
          company.id,
          "revenue",
          revenue,
          revenue,
          `${fulfilled} sale${fulfilled === 1 ? "" : "s"}`,
        ),
      );

      const cogs = revenue * cogsRatio;
      if (cogs > 0) {
        cash -= cogs;
        retainedEarnings -= cogs;
        events.push(
          transactionEvent(ctx.day, company.id, "cogs", cogs, -cogs, "Cost of goods sold"),
        );
      }

      brandReputation = driftToward(brandReputation, avgSatisfaction, REPUTATION_DRIFT_RATE);

      for (let i = 0; i < fulfilled; i++) {
        if (!rng.chance(REVIEW_CHANCE_PER_SALE)) continue;
        const review = generateReview(avgSatisfaction, rng);
        events.push({
          type: "sales.reviewPosted",
          day: ctx.day,
          companyId: company.id,
          authorName: review.authorName,
          rating: review.rating,
          text: review.text,
        });
      }
    }

    if (lostSales > 0) {
      brandReputation -= lostSales * LOST_SALE_REPUTATION_PENALTY;
    }
    brandReputation = Math.min(100, Math.max(0, brandReputation));

    events.push({
      type: "sales.daySummary",
      day: ctx.day,
      companyId: company.id,
      demand,
      fulfilled,
      lostSales,
      quality,
      capacity,
      avgSatisfaction,
      revenue,
    });

    if (
      cash === company.cash &&
      retainedEarnings === company.retainedEarnings &&
      brandReputation === company.brandReputation
    ) {
      return company;
    }
    return { ...company, cash, retainedEarnings, brandReputation };
  });

  return { state: { ...state, companies }, events };
};
