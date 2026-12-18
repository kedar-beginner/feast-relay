import test from "node:test";
import assert from "node:assert/strict";

import {
  validateScoringConfig,
  normalizeCost,
  normalizeReliability,
  calculateCapacityUtilization,
  calculateScoreContributions,
  scoreCandidate,
} from "../src/modules/matching/scoring.js";

import {
  DEFAULT_SCORING_CONFIG,
} from "../src/modules/matching/scoring.config.js";

import {
  assessDeliveryRisk,
} from "../src/modules/geospatial/delivery-risk.js";

import type {
  RescueCandidate,
  CandidateScoringInput,
} from "../src/modules/matching/matching.types.js";

function assertApproximatelyEqual(
  actual: number,

  expected: number,

  tolerance = 0.000001,
): void {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,

    `Expected ${expected}, received ${actual}`,
  );
}

function createCandidate(
  deadline = "2026-12-18T12:40:00.000Z",
): RescueCandidate {
  const currentTime =
    "2026-12-18T12:00:00.000Z";

  const deliveryCompletedAt =
    "2026-12-18T12:30:00.000Z";

  return {
    donationId: "D1",

    volunteerId: "V1",

    ngoId: "N1",

    route: {
      volunteerToPickupKm: 2,

      pickupToNgoKm: 3,

      totalDistanceKm: 5,
    },

    estimate: {
      geographicalDistanceKm: 5,

      estimatedRoadDistanceKm: 6.5,

      volunteerToPickupMinutes: 8,

      pickupToNgoMinutes: 12,

      waitingMinutes: 0,

      pickupHandlingMinutes: 5,

      deliveryHandlingMinutes: 5,

      totalTravelMinutes: 20,

      totalDurationMinutes: 30,

      pickupArrivalAt:
        "2026-12-18T12:08:00.000Z",

      pickupCompletedAt:
        "2026-12-18T12:13:00.000Z",

      ngoArrivalAt:
        "2026-12-18T12:25:00.000Z",

      deliveryCompletedAt,
    },

    risk: assessDeliveryRisk({
      currentTime,

      deliveryDeadline: deadline,

      deliveryCompletedAt,
    }),
  };
}

function createInput(
  overrides: Partial<CandidateScoringInput> = {},
): CandidateScoringInput {
  return {
    candidate: createCandidate(),

    donationQuantity: 150,

    volunteerCapacity: 200,

    ...overrides,
  };
}

test("accepts default scoring configuration", () => {
  assert.doesNotThrow(() =>
    validateScoringConfig(
      DEFAULT_SCORING_CONFIG,
    ),
  );
});

test("rejects weights exceeding total of one", () => {
  assert.throws(
    () =>
      validateScoringConfig({
        ...DEFAULT_SCORING_CONFIG,

        weights: {
          ...DEFAULT_SCORING_CONFIG.weights,

          reliability: 0.9,
        },
      }),
    RangeError,
  );
});

test("rejects negative weights", () => {
  assert.throws(
    () =>
      validateScoringConfig({
        ...DEFAULT_SCORING_CONFIG,

        weights: {
          ...DEFAULT_SCORING_CONFIG.weights,

          distance: -0.2,
        },
      }),
    RangeError,
  );
});

test("rejects zero reference distance", () => {
  assert.throws(
    () =>
      validateScoringConfig({
        ...DEFAULT_SCORING_CONFIG,

        referenceDistanceKm: 0,
      }),
    RangeError,
  );
});

test("rejects zero reference duration", () => {
  assert.throws(
    () =>
      validateScoringConfig({
        ...DEFAULT_SCORING_CONFIG,

        referenceDurationMinutes: 0,
      }),
    RangeError,
  );
});

test("zero cost receives maximum score", () => {
  assert.equal(normalizeCost(0, 10), 1);
});

test("reference cost receives half score", () => {
  assert.equal(normalizeCost(10, 10), 0.5);
});

test("normalizes cost correctly", () => {
  assertApproximatelyEqual(
    normalizeCost(5, 10),
    2 / 3,
  );
});

test("rejects negative cost", () => {
  assert.throws(
    () => normalizeCost(-5, 10),
    RangeError,
  );
});

test("rejects infinite cost", () => {
  assert.throws(
    () => normalizeCost(Infinity, 10),
    RangeError,
  );
});

test("cost score decreases as distance increases", () => {
  let previous = 1;

  for (let distance = 0; distance <= 100; distance++) {
    const score = normalizeCost(distance, 10);

    assert.ok(score <= previous);

    previous = score;
  }
});

test("zero risk receives maximum reliability", () => {
  assert.equal(normalizeReliability(0), 1);
});

test("maximum risk receives zero reliability", () => {
  assert.equal(normalizeReliability(100), 0);
});

test("normalizes risk correctly", () => {
  assertApproximatelyEqual(
    normalizeReliability(20),
    0.8,
  );
});

test("rejects out-of-range risk scores", () => {
  assert.throws(
    () => normalizeReliability(101),
    RangeError,
  );

  assert.throws(
    () => normalizeReliability(-1),
    RangeError,
  );
});

test("calculates capacity utilization", () => {
  assert.equal(
    calculateCapacityUtilization(150, 200),
    0.75,
  );
});

test("exact capacity receives maximum utilization", () => {
  assert.equal(
    calculateCapacityUtilization(150, 150),
    1,
  );
});

test("rejects insufficient volunteer capacity", () => {
  assert.throws(
    () =>
      calculateCapacityUtilization(200, 150),
    RangeError,
  );
});

test("rejects zero volunteer capacity", () => {
  assert.throws(
    () =>
      calculateCapacityUtilization(100, 0),
    RangeError,
  );
});

test("calculates weighted contributions correctly", () => {
  const result = calculateScoreContributions({
    reliability: 0.8,

    distance: 2 / 3,

    duration: 0.5,

    utilization: 0.75,
  });

  assertApproximatelyEqual(
    result.reliability,
    36,
  );

  assertApproximatelyEqual(
    result.distance,
    40 / 3,
  );

  assertApproximatelyEqual(
    result.duration,
    7.5,
  );

  assertApproximatelyEqual(
    result.utilization,
    15,
  );
});

test("returns preferred tier for buffered candidate", () => {
  const result = scoreCandidate(createInput());

  assert.ok(result);

  assert.equal(
    result.score.tier,
    "PREFERRED",
  );
});

test("returns fallback tier for insufficient buffer", () => {
  const result = scoreCandidate(
    createInput({
      candidate: createCandidate(
        "2026-12-18T12:32:00.000Z",
      ),
    }),
  );

  assert.ok(result);

  assert.equal(
    result.score.tier,
    "FALLBACK",
  );
});

test("excludes infeasible candidates", () => {
  const result = scoreCandidate(
    createInput({
      candidate: createCandidate(
        "2026-12-18T12:25:00.000Z",
      ),
    }),
  );

  assert.equal(result, null);
});

test("final score remains within valid range", () => {
  const result = scoreCandidate(createInput());

  assert.ok(result);

  assert.ok(result.score.totalScore >= 0);

  assert.ok(result.score.totalScore <= 100);
});

test("contributions sum to the final score", () => {
  const result = scoreCandidate(createInput());

  assert.ok(result);

  const contributions =
    result.score.contributions;

  const sum =
    contributions.reliability +
    contributions.distance +
    contributions.duration +
    contributions.utilization;

  assertApproximatelyEqual(
    result.score.totalScore,
    sum,
  );
});

test("higher capacity utilization improves score", () => {
  const first = scoreCandidate(
    createInput({
      volunteerCapacity: 150,
    }),
  );

  const second = scoreCandidate(
    createInput({
      volunteerCapacity: 500,
    }),
  );

  assert.ok(first);
  assert.ok(second);

  assert.ok(
    first.score.totalScore >
      second.score.totalScore,
  );
});

test("lower risk improves score under equal conditions", () => {
  const first = scoreCandidate(
    createInput({
      candidate: createCandidate(
        "2026-12-18T13:00:00.000Z",
      ),
    }),
  );

  const second = scoreCandidate(
    createInput({
      candidate: createCandidate(
        "2026-12-18T12:37:00.000Z",
      ),
    }),
  );

  assert.ok(first);
  assert.ok(second);

  assert.ok(
    first.score.totalScore >
      second.score.totalScore,
  );
});

test("supports distance-only scoring", () => {
  const result = scoreCandidate(
    createInput(),

    {
      ...DEFAULT_SCORING_CONFIG,

      weights: {
        reliability: 0,

        distance: 1,

        duration: 0,

        utilization: 0,
      },
    },
  );

  assert.ok(result);

  const expected = normalizeCost(6.5, 10) * 100;

  assertApproximatelyEqual(
    result.score.totalScore,
    expected,
  );
});

test("scoring is deterministic", () => {
  const input = createInput();

  const first = scoreCandidate(input);

  const second = scoreCandidate(input);

  assert.deepEqual(first, second);
});