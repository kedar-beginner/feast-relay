import {
  BoundedHeap,
} from "../../utils/bounded-heap.js";

import {
  generateRescueCandidates,
  DEFAULT_CANDIDATE_GENERATION_CONFIG,
} from "./candidate-generator.js";

import {
  scoreCandidate,
  validateScoringConfig,
} from "./scoring.js";

import {
  DEFAULT_SCORING_CONFIG,
} from "./scoring.config.js";

import {
  compareCandidates,
} from "./ranking.js";

import type {
  MatchingInput,
  MatchingConfig,
  MatchingResult,
  MatchingOutcome,
  MatchingSummary,
  ScoredCandidate,
} from "./matching.types.js";

export const DEFAULT_TOP_K = 5;

export const MAX_TOP_K = 100;

export const DEFAULT_MATCHING_CONFIG:
  MatchingConfig = {
    generation:
      DEFAULT_CANDIDATE_GENERATION_CONFIG,

    scoring:
      DEFAULT_SCORING_CONFIG,
  };

function determineMatchingOutcome(
  donationEligible: boolean,

  eligibleVolunteers: number,

  eligibleNgos: number,

  feasibleCombinations: number,

  preferredCombinations: number,
): MatchingOutcome {
  if (!donationEligible) {
    return "DONATION_INELIGIBLE";
  }

  if (eligibleVolunteers === 0) {
    return "NO_ELIGIBLE_VOLUNTEERS";
  }

  if (eligibleNgos === 0) {
    return "NO_ELIGIBLE_NGOS";
  }

  if (feasibleCombinations === 0) {
    return "NO_FEASIBLE_ROUTE";
  }

  if (preferredCombinations === 0) {
    return "FALLBACK_ONLY";
  }

  return "MATCH_FOUND";
}

export function findBestRescuePlans(
  input: MatchingInput,

  config: MatchingConfig =
    DEFAULT_MATCHING_CONFIG,
): MatchingResult {
  const topK = input.topK ?? DEFAULT_TOP_K;

  if (
    !Number.isSafeInteger(topK) ||
    topK <= 0 ||
    topK > MAX_TOP_K
  ) {
    throw new RangeError(
      `topK must be an integer between 1 and ${MAX_TOP_K}`,
    );
  }

  validateScoringConfig(config.scoring);

  const generation = generateRescueCandidates(
    input,
    config.generation,
  );

  const { eligibility } = generation;

  const volunteerCapacityById = new Map<
    string,
    number
  >();

  for (
    const volunteer of
    eligibility.volunteers.eligible
  ) {
    volunteerCapacityById.set(
      volunteer.id,
      volunteer.capacity,
    );
  }

  const bestCandidates =
    new BoundedHeap<ScoredCandidate>(
      topK,
      compareCandidates,
    );

  let evaluatedCombinations = 0;

  let feasibleCombinations = 0;

  let infeasibleCombinations = 0;

  let preferredCombinations = 0;

  let fallbackCombinations = 0;

  for (const candidate of generation.candidates) {
    evaluatedCombinations++;

    if (!candidate.risk.isFeasible) {
      infeasibleCombinations++;

      continue;
    }

    const volunteerCapacity =
      volunteerCapacityById.get(
        candidate.volunteerId,
      );

    if (volunteerCapacity === undefined) {
      throw new Error(
        "Candidate references an unknown volunteer",
      );
    }

    const scoredCandidate = scoreCandidate(
      {
        candidate,

        donationQuantity:
          input.donation.quantity,

        volunteerCapacity,
      },
      config.scoring,
    );

    if (!scoredCandidate) {
      throw new Error(
        "Feasible candidate could not be scored",
      );
    }

    feasibleCombinations++;

    if (
      scoredCandidate.score.tier === "PREFERRED"
    ) {
      preferredCombinations++;
    } else {
      fallbackCombinations++;
    }

    bestCandidates.offer(scoredCandidate);
  }

  const recommendations =
    bestCandidates.toSortedArray();

  const naiveDistanceCalculations =
    evaluatedCombinations * 2;

  const summary: MatchingSummary = {
    evaluatedCombinations,

    feasibleCombinations,

    infeasibleCombinations,

    preferredCombinations,

    fallbackCombinations,

    distanceCalculations:
      generation.distanceCalculations,

    naiveDistanceCalculations,

    avoidedDistanceCalculations:
      naiveDistanceCalculations -
      generation.distanceCalculations,

    returnedRecommendations:
      recommendations.length,

    requestedRecommendations: topK,
  };

  const outcome = determineMatchingOutcome(
    eligibility.donationEligibility.eligible,

    eligibility.volunteers.eligible.length,

    eligibility.ngos.eligible.length,

    feasibleCombinations,

    preferredCombinations,
  );

  return {
    donationId: input.donation.id,

    outcome,

    recommendations,

    eligibility,

    summary,
  };
}