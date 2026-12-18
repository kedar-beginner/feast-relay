import test from "node:test";
import assert from "node:assert/strict";

import {
  compareCandidates,
} from "../src/modules/matching/ranking.js";

import {
  generateRescueCandidates,
} from "../src/modules/matching/candidate-generator.js";

import {
  scoreCandidate,
} from "../src/modules/matching/scoring.js";

import type {
  ScoredCandidate,
  RecommendationTier,
  EligibilityInput,
} from "../src/modules/matching/matching.types.js";

const now = "2026-12-18T12:00:00.000Z";

const input: EligibilityInput = {
  currentTime: now,

  donation: {
    id: "D1",
    donorName: "Test Donor",
    foodName: "Rice",
    foodType: "VEG",
    quantity: 100,
    pickupAddress: "Guwahati, Assam",
    latitude: 26.18,
    longitude: 91.74,
    status: "AVAILABLE",
    pickupAvailableAt: now,
    deliveryDeadline:
      "2026-12-18T14:00:00.000Z",
    createdAt: now,
    updatedAt: now,
  },

  volunteers: [
    {
      id: "V1",
      name: "Volunteer",
      phone: "9999999999",
      vehicleType: "CAR",
      capacity: 200,
      latitude: 26.18,
      longitude: 91.74,
      status: "AVAILABLE",
      createdAt: now,
      updatedAt: now,
    },
  ],

  ngos: [
    {
      id: "N1",
      name: "Helping Hands",
      address: "Guwahati, Assam",
      latitude: 26.18,
      longitude: 91.74,
      totalCapacity: 300,
      reservedCapacity: 0,
      receivedQuantity: 0,
      remainingCapacity: 300,
      acceptedFoodTypes: ["VEG"],
      status: "ACTIVE",
      createdAt: now,
      updatedAt: now,
    },
  ],
};

function createCandidate(
  score: number,

  tier: RecommendationTier = "PREFERRED",

  slack = 20,

  distance = 5,

  volunteerId = "V1",

  ngoId = "N1",
): ScoredCandidate {
  const result = generateRescueCandidates(input);

  const [candidate] = Array.from(
    result.candidates,
  );

  assert.ok(candidate);

  const scored = scoreCandidate({
    candidate,
    donationQuantity: 100,
    volunteerCapacity: 200,
  });

  assert.ok(scored);

  return {
    ...scored,

    volunteerId,
    ngoId,

    score: {
      ...scored.score,
      totalScore: score,
      tier,
    },

    risk: {
      ...scored.risk,
      slackMinutes: slack,
    },

    estimate: {
      ...scored.estimate,
      estimatedRoadDistanceKm: distance,
    },
  };
}

test("preferred outranks higher scoring fallback", () => {
  const first = createCandidate(60, "PREFERRED");

  const second = createCandidate(95, "FALLBACK");

  assert.ok(compareCandidates(first, second) > 0);
});

test("higher score wins within the same tier", () => {
  const first = createCandidate(90);

  const second = createCandidate(80);

  assert.ok(compareCandidates(first, second) > 0);
});

test("higher slack resolves equal scores", () => {
  const first = createCandidate(
    80,
    "PREFERRED",
    30,
  );

  const second = createCandidate(
    80,
    "PREFERRED",
    20,
  );

  assert.ok(compareCandidates(first, second) > 0);
});

test("shorter distance resolves equal slack", () => {
  const first = createCandidate(
    80,
    "PREFERRED",
    20,
    5,
  );

  const second = createCandidate(
    80,
    "PREFERRED",
    20,
    10,
  );

  assert.ok(compareCandidates(first, second) > 0);
});

test("volunteer ID provides deterministic tie-breaking", () => {
  const first = createCandidate(
    80, "PREFERRED", 20, 5, "V1",
  );

  const second = createCandidate(
    80, "PREFERRED", 20, 5, "V2",
  );

  assert.ok(compareCandidates(first, second) > 0);
});

test("NGO ID provides final tie-breaking", () => {
  const first = createCandidate(
    80, "PREFERRED", 20, 5, "V1", "N1",
  );

  const second = createCandidate(
    80, "PREFERRED", 20, 5, "V1", "N2",
  );

  assert.ok(compareCandidates(first, second) > 0);
});

test("identical candidates compare equally", () => {
  const candidate = createCandidate(80);

  assert.equal(
    compareCandidates(candidate, candidate),
    0,
  );
});

test("comparator satisfies antisymmetry", () => {
  const first = createCandidate(90);

  const second = createCandidate(60);

  assert.equal(
    Math.sign(compareCandidates(first, second)),

    -Math.sign(compareCandidates(second, first)),
  );
});

test("comparator satisfies transitivity", () => {
  const first = createCandidate(90);

  const second = createCandidate(80);

  const third = createCandidate(70);

  assert.ok(compareCandidates(first, second) > 0);

  assert.ok(compareCandidates(second, third) > 0);

  assert.ok(compareCandidates(first, third) > 0);
});