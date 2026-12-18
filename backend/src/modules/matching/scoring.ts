import {
  DEFAULT_SCORING_CONFIG,
} from "./scoring.config.js";

import type {
  ScoringConfig,
  CandidateScoringInput,
  NormalizedFeatures,
  ScoreContributions,
  ScoredCandidate,
  RecommendationTier,
} from "./matching.types.js";

export function validateScoringConfig(
  config: ScoringConfig,
): void {
  const {
    weights,
    referenceDistanceKm,
    referenceDurationMinutes,
  } = config;

  const values = [
    weights.reliability,
    weights.distance,
    weights.duration,
    weights.utilization,
  ];

  for (const weight of values) {
    if (
      !Number.isFinite(weight) ||
      weight < 0 ||
      weight > 1
    ) {
      throw new RangeError(
        "Scoring weights must be between 0 and 1",
      );
    }
  }

  const weightSum = values.reduce(
    (sum, weight) => sum + weight,
    0,
  );

  if (Math.abs(weightSum - 1) > 1e-9) {
    throw new RangeError(
      "Scoring weights must sum to 1",
    );
  }

  if (
    !Number.isFinite(referenceDistanceKm) ||
    referenceDistanceKm <= 0
  ) {
    throw new RangeError(
      "Reference distance must be positive",
    );
  }

  if (
    !Number.isFinite(referenceDurationMinutes) ||
    referenceDurationMinutes <= 0
  ) {
    throw new RangeError(
      "Reference duration must be positive",
    );
  }
}

export function normalizeCost(
  value: number,

  reference: number,
): number {
  if (
    !Number.isFinite(value) ||
    value < 0
  ) {
    throw new RangeError(
      "Cost must be a non-negative finite number",
    );
  }

  if (
    !Number.isFinite(reference) ||
    reference <= 0
  ) {
    throw new RangeError(
      "Reference must be a positive finite number",
    );
  }

  return 1 / (1 + value / reference);
}

export function normalizeReliability(
  riskScore: number,
): number {
  if (
    !Number.isFinite(riskScore) ||
    riskScore < 0 ||
    riskScore > 100
  ) {
    throw new RangeError(
      "Risk score must be between 0 and 100",
    );
  }

  return 1 - riskScore / 100;
}

export function calculateCapacityUtilization(
  donationQuantity: number,

  volunteerCapacity: number,
): number {
  if (
    !Number.isSafeInteger(donationQuantity) ||
    donationQuantity <= 0
  ) {
    throw new RangeError(
      "Donation quantity must be a positive integer",
    );
  }

  if (
    !Number.isSafeInteger(volunteerCapacity) ||
    volunteerCapacity <= 0
  ) {
    throw new RangeError(
      "Volunteer capacity must be a positive integer",
    );
  }

  if (donationQuantity > volunteerCapacity) {
    throw new RangeError(
      "Donation exceeds volunteer capacity",
    );
  }

  return donationQuantity / volunteerCapacity;
}

export function calculateNormalizedFeatures(
  input: CandidateScoringInput,

  config: ScoringConfig =
    DEFAULT_SCORING_CONFIG,
): NormalizedFeatures {
  const {
    candidate,
    donationQuantity,
    volunteerCapacity,
  } = input;

  return {
    reliability: normalizeReliability(
      candidate.risk.riskScore,
    ),

    distance: normalizeCost(
      candidate.estimate
        .estimatedRoadDistanceKm,

      config.referenceDistanceKm,
    ),

    duration: normalizeCost(
      candidate.estimate.totalDurationMinutes,

      config.referenceDurationMinutes,
    ),

    utilization: calculateCapacityUtilization(
      donationQuantity,

      volunteerCapacity,
    ),
  };
}

export function calculateScoreContributions(
  features: NormalizedFeatures,

  config: ScoringConfig =
    DEFAULT_SCORING_CONFIG,
): ScoreContributions {
  const { weights } = config;

  return {
    reliability:
      features.reliability *
      weights.reliability *
      100,

    distance:
      features.distance *
      weights.distance *
      100,

    duration:
      features.duration *
      weights.duration *
      100,

    utilization:
      features.utilization *
      weights.utilization *
      100,
  };
}

export function scoreCandidate(
  input: CandidateScoringInput,

  config: ScoringConfig =
    DEFAULT_SCORING_CONFIG,
): ScoredCandidate | null {
  validateScoringConfig(config);

  const { candidate } = input;

  if (!candidate.risk.isFeasible) {
    return null;
  }

  const normalizedFeatures =
    calculateNormalizedFeatures(
      input,
      config,
    );

  const contributions =
    calculateScoreContributions(
      normalizedFeatures,
      config,
    );

  const rawScore =
    contributions.reliability +
    contributions.distance +
    contributions.duration +
    contributions.utilization;

  const totalScore = Math.max(
    0,
    Math.min(100, rawScore),
  );

  const tier: RecommendationTier =
    candidate.risk.meetsRequiredBuffer
      ? "PREFERRED"
      : "FALLBACK";

  return {
    ...candidate,

    score: {
      totalScore,

      tier,

      normalizedFeatures,

      contributions,
    },
  };
}