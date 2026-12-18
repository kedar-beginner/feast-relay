import test from "node:test";
import assert from "node:assert/strict";

import {
  generateRescueCandidates,
  summarizeCandidateGeneration,
  DEFAULT_CANDIDATE_GENERATION_CONFIG,
} from "../src/modules/matching/candidate-generator.js";

import {
  estimateRescueTime,
} from "../src/modules/geospatial/travel-time.js";

import type {
  Donation,
} from "../src/modules/donations/donation.types.js";

import type {
  Volunteer,
} from "../src/modules/volunteers/volunteer.types.js";

import type {
  NgoWithCapacity,
} from "../src/modules/ngos/ngo.types.js";

import type {
  EligibilityInput,
} from "../src/modules/matching/matching.types.js";

const currentTime =
  "2026-12-18T12:00:00.000Z";

const donation: Donation = {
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

  createdAt: currentTime,

  updatedAt: currentTime,
};

function createVolunteer(
  overrides: Partial<Volunteer> = {},
): Volunteer {
  return {
    id: "V1",

    name: "Test Volunteer",

    phone: "9999999999",

    vehicleType: "BIKE",

    capacity: 200,

    latitude: 26.182,

    longitude: 91.75,

    status: "AVAILABLE",

    createdAt: currentTime,

    updatedAt: currentTime,

    ...overrides,
  };
}

function createNgo(
  overrides: Partial<NgoWithCapacity> = {},
): NgoWithCapacity {
  return {
    id: "N1",

    name: "Helping Hands",

    address: "Guwahati, Assam",

    latitude: 26.175,

    longitude: 91.72,

    totalCapacity: 500,

    reservedCapacity: 100,

    receivedQuantity: 100,

    remainingCapacity: 300,

    acceptedFoodTypes: ["VEG", "VEGAN"],

    status: "ACTIVE",

    createdAt: currentTime,

    updatedAt: currentTime,

    ...overrides,
  };
}

function createInput(
  overrides: Partial<EligibilityInput> = {},
): EligibilityInput {
  return {
    donation,

    currentTime,

    volunteers: [
      createVolunteer({ id: "V1" }),

      createVolunteer({
        id: "V2",
        vehicleType: "CAR",
        latitude: 26.16,
      }),
    ],

    ngos: [
      createNgo({ id: "N1" }),

      createNgo({
        id: "N2",
        longitude: 91.69,
      }),
    ],

    ...overrides,
  };
}

test("generates all eligible combinations", () => {
  const result = generateRescueCandidates(
    createInput(),
  );

  const candidates = Array.from(
    result.candidates,
  );

  assert.equal(candidates.length, 4);
});

test("generates unique volunteer NGO pairs", () => {
  const result = generateRescueCandidates(
    createInput(),
  );

  const pairs = new Set<string>();

  for (const candidate of result.candidates) {
    pairs.add(
      `${candidate.volunteerId}-${candidate.ngoId}`,
    );
  }

  assert.equal(pairs.size, 4);

  assert.ok(pairs.has("V1-N1"));
  assert.ok(pairs.has("V1-N2"));
  assert.ok(pairs.has("V2-N1"));
  assert.ok(pairs.has("V2-N2"));
});

test("precomputes distances once per entity", () => {
  const result = generateRescueCandidates(
    createInput(),
  );

  assert.equal(result.distanceCalculations, 4);
});

test("excludes unavailable volunteers", () => {
  const result = generateRescueCandidates(
    createInput({
      volunteers: [
        createVolunteer({
          id: "V1",
          status: "OFFLINE",
        }),

        createVolunteer({
          id: "V2",
        }),
      ],
    }),
  );

  const candidates = Array.from(
    result.candidates,
  );

  assert.equal(candidates.length, 2);

  assert.ok(
    candidates.every(
      (candidate) =>
        candidate.volunteerId === "V2",
    ),
  );
});

test("excludes incompatible NGOs", () => {
  const result = generateRescueCandidates(
    createInput({
      ngos: [
        createNgo({
          id: "N1",
          acceptedFoodTypes: ["NON_VEG"],
        }),

        createNgo({
          id: "N2",
        }),
      ],
    }),
  );

  const candidates = Array.from(
    result.candidates,
  );

  assert.equal(candidates.length, 2);

  assert.ok(
    candidates.every(
      (candidate) => candidate.ngoId === "N2",
    ),
  );
});

test("generates no candidates for rejected donation", () => {
  const result = generateRescueCandidates(
    createInput({
      donation: {
        ...donation,
        status: "REJECTED",
      },
    }),
  );

  assert.equal(
    Array.from(result.candidates).length,
    0,
  );

  assert.equal(result.distanceCalculations, 0);
});

test("handles empty volunteer list", () => {
  const result = generateRescueCandidates(
    createInput({
      volunteers: [],
    }),
  );

  assert.equal(
    Array.from(result.candidates).length,
    0,
  );

  assert.equal(result.distanceCalculations, 0);
});

test("handles empty NGO list", () => {
  const result = generateRescueCandidates(
    createInput({
      ngos: [],
    }),
  );

  assert.equal(
    Array.from(result.candidates).length,
    0,
  );

  assert.equal(result.distanceCalculations, 0);
});

test("recognizes feasible rescue candidates", () => {
  const result = generateRescueCandidates(
    createInput(),
  );

  const candidates = Array.from(
    result.candidates,
  );

  assert.equal(candidates.length, 4);

  assert.ok(
    candidates.every(
      (candidate) => candidate.risk.isFeasible,
    ),
  );
});

test("preserves deadline-infeasible candidates for explanation", () => {
  const result = generateRescueCandidates(
    createInput({
      donation: {
        ...donation,

        deliveryDeadline:
          "2026-12-18T12:15:00.000Z",
      },
    }),
  );

  const candidates = Array.from(
    result.candidates,
  );

  assert.equal(candidates.length, 4);

  assert.ok(
    candidates.every(
      (candidate) =>
        candidate.risk.riskLevel === "INFEASIBLE",
    ),
  );
});

test("precomputed distances preserve original ETA results", () => {
  const volunteer = createVolunteer();

  const ngo = createNgo();

  const result = generateRescueCandidates(
    createInput({
      volunteers: [volunteer],
      ngos: [ngo],
    }),
  );

  const [candidate] = Array.from(
    result.candidates,
  );

  assert.ok(candidate);

  const originalEstimate = estimateRescueTime({
    volunteer,

    pickup: donation,

    ngo,

    vehicleType: volunteer.vehicleType,

    currentTime,

    pickupAvailableAt:
      donation.pickupAvailableAt,
  });

  assert.deepEqual(
    candidate.estimate,
    originalEstimate,
  );
});

test("route distance equals sum of individual segments", () => {
  const result = generateRescueCandidates(
    createInput(),
  );

  for (const candidate of result.candidates) {
    assert.equal(
      candidate.route.totalDistanceKm,

      candidate.route.volunteerToPickupKm +
        candidate.route.pickupToNgoKm,
    );
  }
});

test("generator produces candidates one at a time", () => {
  const result = generateRescueCandidates(
    createInput(),
  );

  const first = result.candidates.next();

  assert.equal(first.done, false);

  const remaining = Array.from(
    result.candidates,
  );

  assert.equal(remaining.length, 3);
});

test("candidate generator is exhausted after iteration", () => {
  const result = generateRescueCandidates(
    createInput(),
  );

  const first = Array.from(result.candidates);

  const second = Array.from(result.candidates);

  assert.equal(first.length, 4);

  assert.equal(second.length, 0);
});

test("calculates correct generation metrics", () => {
  const result = generateRescueCandidates(
    createInput(),
  );

  const summary =
    summarizeCandidateGeneration(result);

  assert.equal(
    summary.evaluatedCombinations,
    4,
  );

  assert.equal(
    summary.feasibleCombinations,
    4,
  );

  assert.equal(
    summary.infeasibleCombinations,
    0,
  );

  assert.equal(
    summary.distanceCalculations,
    4,
  );

  assert.equal(
    summary.naiveDistanceCalculations,
    8,
  );

  assert.equal(
    summary.avoidedDistanceCalculations,
    4,
  );
});

test("supports configurable traffic conditions", () => {
  const input = createInput({
    volunteers: [createVolunteer()],

    ngos: [createNgo()],
  });

  const normal = generateRescueCandidates(input);

  const congested = generateRescueCandidates(
    input,
    {
      ...DEFAULT_CANDIDATE_GENERATION_CONFIG,

      travelTime: {
        ...DEFAULT_CANDIDATE_GENERATION_CONFIG
          .travelTime,

        vehicleSpeedsKmph: {
          ...DEFAULT_CANDIDATE_GENERATION_CONFIG
            .travelTime.vehicleSpeedsKmph,

          BIKE: 10,
        },
      },
    },
  );

  const [normalCandidate] = Array.from(
    normal.candidates,
  );

  const [congestedCandidate] = Array.from(
    congested.candidates,
  );

  assert.ok(normalCandidate);
  assert.ok(congestedCandidate);

  assert.ok(
    congestedCandidate.estimate
      .totalDurationMinutes >
      normalCandidate.estimate
        .totalDurationMinutes,
  );
});

test("produces deterministic candidates", () => {
  const input = createInput();

  const first = Array.from(
    generateRescueCandidates(input).candidates,
  );

  const second = Array.from(
    generateRescueCandidates(input).candidates,
  );

  assert.deepEqual(first, second);
});

test("precomputes 150 distances for 5000 combinations", () => {
  const volunteers = Array.from(
    { length: 100 },

    (_, index) =>
      createVolunteer({
        id: `V${index}`,
      }),
  );

  const ngos = Array.from(
    { length: 50 },

    (_, index) =>
      createNgo({
        id: `N${index}`,
      }),
  );

  const result = generateRescueCandidates(
    createInput({
      volunteers,
      ngos,
    }),
  );

  const summary =
    summarizeCandidateGeneration(result);

  assert.equal(
    summary.evaluatedCombinations,
    5000,
  );

  assert.equal(
    summary.distanceCalculations,
    150,
  );

  assert.equal(
    summary.naiveDistanceCalculations,
    10000,
  );

  assert.equal(
    summary.avoidedDistanceCalculations,
    9850,
  );
});