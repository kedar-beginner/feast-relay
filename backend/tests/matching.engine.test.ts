import test from "node:test";
import assert from "node:assert/strict";

import {
  findBestRescuePlans,
} from "../src/modules/matching/matching.engine.js";

import {
  generateRescueCandidates,
} from "../src/modules/matching/candidate-generator.js";

import {
  scoreCandidate,
} from "../src/modules/matching/scoring.js";

import {
  compareCandidates,
} from "../src/modules/matching/ranking.js";

import type {
  MatchingInput,
  ScoredCandidate,
} from "../src/modules/matching/matching.types.js";

import type {
  Volunteer,
} from "../src/modules/volunteers/volunteer.types.js";

import type {
  NgoWithCapacity,
} from "../src/modules/ngos/ngo.types.js";

const now = "2026-12-18T12:00:00.000Z";

function createVolunteer(
  index: number,
): Volunteer {
  return {
    id: `V${index}`,

    name: `Volunteer ${index}`,

    phone: "9999999999",

    vehicleType: index % 2 === 0
      ? "CAR"
      : "BIKE",

    capacity: 200 + index,

    latitude: 26.18 + index * 0.001,

    longitude: 91.74,

    status: "AVAILABLE",

    createdAt: now,

    updatedAt: now,
  };
}

function createNgo(
  index: number,
): NgoWithCapacity {
  return {
    id: `N${index}`,

    name: `NGO ${index}`,

    address: "Guwahati, Assam",

    latitude: 26.17,

    longitude: 91.72 + index * 0.001,

    totalCapacity: 500,

    reservedCapacity: 0,

    receivedQuantity: 0,

    remainingCapacity: 500,

    acceptedFoodTypes: ["VEG"],

    status: "ACTIVE",

    createdAt: now,

    updatedAt: now,
  };
}

function createInput(
  overrides: Partial<MatchingInput> = {},
): MatchingInput {
  return {
    donation: {
      id: "D1",

      donorName: "Grand Wedding Hall",

      foodName: "Vegetable Pulao",

      quantity: 150,

      foodType: "VEG",

      pickupAddress: "Pan Bazaar, Guwahati",

      latitude: 26.185,

      longitude: 91.746,

      pickupAvailableAt:
        "2026-12-18T12:10:00.000Z",

      deliveryDeadline:
        "2026-12-18T14:00:00.000Z",

      status: "AVAILABLE",

      createdAt: now,

      updatedAt: now,
    },

    volunteers: Array.from(
      { length: 5 },
      (_, index) => createVolunteer(index),
    ),

    ngos: Array.from(
      { length: 4 },
      (_, index) => createNgo(index),
    ),

    currentTime: now,

    ...overrides,
  };
}

test("returns five recommendations by default", () => {
  const result = findBestRescuePlans(
    createInput(),
  );

  assert.equal(
    result.recommendations.length,
    5,
  );

  assert.equal(result.outcome, "MATCH_FOUND");
});

test("supports custom topK", () => {
  const result = findBestRescuePlans(
    createInput({ topK: 3 }),
  );

  assert.equal(result.recommendations.length, 3);
});

test("supports single best recommendation", () => {
  const result = findBestRescuePlans(
    createInput({ topK: 1 }),
  );

  assert.equal(result.recommendations.length, 1);
});

test("returns fewer candidates when supply is limited", () => {
  const result = findBestRescuePlans(
    createInput({
      volunteers: [createVolunteer(0)],

      ngos: [createNgo(0)],

      topK: 5,
    }),
  );

  assert.equal(result.recommendations.length, 1);
});

test("rejects zero topK", () => {
  assert.throws(
    () =>
      findBestRescuePlans(
        createInput({ topK: 0 }),
      ),
    RangeError,
  );
});

test("rejects excessive topK", () => {
  assert.throws(
    () =>
      findBestRescuePlans(
        createInput({ topK: 101 }),
      ),
    RangeError,
  );
});

test("returns no eligible volunteer outcome", () => {
  const result = findBestRescuePlans(
    createInput({
      volunteers: [],
    }),
  );

  assert.equal(
    result.outcome,
    "NO_ELIGIBLE_VOLUNTEERS",
  );

  assert.equal(result.recommendations.length, 0);
});

test("returns no eligible NGO outcome", () => {
  const result = findBestRescuePlans(
    createInput({
      ngos: [],
    }),
  );

  assert.equal(
    result.outcome,
    "NO_ELIGIBLE_NGOS",
  );
});

test("rejects pending donation", () => {
  const input = createInput();

  const result = findBestRescuePlans({
    ...input,

    donation: {
      ...input.donation,

      status: "PENDING_APPROVAL",
    },
  });

  assert.equal(
    result.outcome,
    "DONATION_INELIGIBLE",
  );
});

test("identifies impossible deadline", () => {
  const input = createInput();

  const result = findBestRescuePlans({
    ...input,

    donation: {
      ...input.donation,

      deliveryDeadline:
        "2026-12-18T12:15:00.000Z",
    },
  });

  assert.equal(
    result.outcome,
    "NO_FEASIBLE_ROUTE",
  );

  assert.equal(result.recommendations.length, 0);
});

test("detects fallback-only situation", () => {
  const input = createInput();

  const result = findBestRescuePlans({
    ...input,

    donation: {
      ...input.donation,

      deliveryDeadline:
        "2026-12-18T12:21:00.000Z",
    },

    volunteers: [
      {
        ...createVolunteer(0),

        latitude: input.donation.latitude,

        longitude: input.donation.longitude,
      },
    ],

    ngos: [
      {
        ...createNgo(0),

        latitude: input.donation.latitude,

        longitude: input.donation.longitude,
      },
    ],
  });

  assert.equal(result.outcome, "FALLBACK_ONLY");

  assert.equal(
    result.recommendations[0]?.score.tier,
    "FALLBACK",
  );
});

test("returns candidates in correct ranking order", () => {
  const result = findBestRescuePlans(
    createInput(),
  );

  const candidates = result.recommendations;

  for (let i = 1; i < candidates.length; i++) {
    assert.ok(
      compareCandidates(
        candidates[i - 1]!,
        candidates[i]!,
      ) >= 0,
    );
  }
});

test("never recommends infeasible candidates", () => {
  const result = findBestRescuePlans(
    createInput(),
  );

  assert.ok(
    result.recommendations.every(
      (candidate) => candidate.risk.isFeasible,
    ),
  );
});

test("calculates complete matching statistics", () => {
  const result = findBestRescuePlans(
    createInput(),
  );

  assert.equal(
    result.summary.evaluatedCombinations,
    20,
  );

  assert.equal(
    result.summary.distanceCalculations,
    9,
  );

  assert.equal(
    result.summary.naiveDistanceCalculations,
    40,
  );

  assert.equal(
    result.summary.avoidedDistanceCalculations,
    31,
  );

  assert.equal(
    result.summary.feasibleCombinations +
      result.summary.infeasibleCombinations,

    result.summary.evaluatedCombinations,
  );

  assert.equal(
    result.summary.preferredCombinations +
      result.summary.fallbackCombinations,

    result.summary.feasibleCombinations,
  );
});

test("produces deterministic recommendations", () => {
  const input = createInput();

  const first = findBestRescuePlans(input);

  const second = findBestRescuePlans(input);

  assert.deepEqual(first, second);
});

test("recommendations do not depend on input order", () => {
  const input = createInput();

  const first = findBestRescuePlans(input);

  const second = findBestRescuePlans({
    ...input,

    volunteers: [...input.volunteers].reverse(),

    ngos: [...input.ngos].reverse(),
  });

  assert.deepEqual(
    first.recommendations,

    second.recommendations,
  );
});

test("heap ranking matches exhaustive sorting", () => {
  const input = createInput({
    volunteers: Array.from(
      { length: 30 },
      (_, index) => createVolunteer(index),
    ),

    ngos: Array.from(
      { length: 20 },
      (_, index) => createNgo(index),
    ),

    topK: 7,
  });

  const optimized = findBestRescuePlans(input);

  const generation =
    generateRescueCandidates(input);

  const reference: ScoredCandidate[] = [];

  for (const candidate of generation.candidates) {
    const volunteer = input.volunteers.find(
      (item) =>
        item.id === candidate.volunteerId,
    );

    assert.ok(volunteer);

    const scored = scoreCandidate({
      candidate,

      donationQuantity:
        input.donation.quantity,

      volunteerCapacity:
        volunteer.capacity,
    });

    if (scored) {
      reference.push(scored);
    }
  }

  reference.sort(
    (a, b) => compareCandidates(b, a),
  );

  assert.deepEqual(
    optimized.recommendations,

    reference.slice(0, 7),
  );
});