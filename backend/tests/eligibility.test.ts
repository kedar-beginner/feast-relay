import test from "node:test";
import assert from "node:assert/strict";

import {
  evaluateDonationEligibility,
  evaluateVolunteerEligibility,
  evaluateNgoEligibility,
  filterCandidates,
  calculateEligibilitySummary,
  evaluateCandidateEligibility,
} from "../src/modules/matching/eligibility.js";

import type {
  Donation,
} from "../src/modules/donations/donation.types.js";

import type {
  Volunteer,
} from "../src/modules/volunteers/volunteer.types.js";

import type {
  NgoWithCapacity,
} from "../src/modules/ngos/ngo.types.js";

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

    vehicleType: "CAR",

    capacity: 200,

    latitude: 26.18,

    longitude: 91.74,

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

    latitude: 26.17,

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

test("accepts valid donation", () => {
  const result = evaluateDonationEligibility(
    donation,
    currentTime,
  );

  assert.equal(result.eligible, true);
  assert.equal(result.reasons.length, 0);
});

test("rejects pending donation", () => {
  const result = evaluateDonationEligibility(
    {
      ...donation,
      status: "PENDING_APPROVAL",
    },
    currentTime,
  );

  assert.equal(result.eligible, false);

  assert.ok(
    result.reasons.includes(
      "DONATION_NOT_AVAILABLE",
    ),
  );
});

test("rejects expired donation", () => {
  const result = evaluateDonationEligibility(
    {
      ...donation,
      deliveryDeadline:
        "2026-12-18T11:00:00.000Z",
    },
    currentTime,
  );

  assert.ok(
    result.reasons.includes(
      "DONATION_EXPIRED",
    ),
  );
});

test("rejects donation with zero quantity", () => {
  const result = evaluateDonationEligibility(
    {
      ...donation,
      quantity: 0,
    },
    currentTime,
  );

  assert.ok(
    result.reasons.includes(
      "DONATION_INVALID_QUANTITY",
    ),
  );
});

test("reports multiple donation violations", () => {
  const result = evaluateDonationEligibility(
    {
      ...donation,

      status: "REJECTED",

      quantity: -10,

      deliveryDeadline:
        "2026-12-18T11:00:00.000Z",
    },
    currentTime,
  );

  assert.equal(result.reasons.length, 3);
});

test("accepts available volunteer", () => {
  const result = evaluateVolunteerEligibility(
    donation,
    createVolunteer(),
  );

  assert.equal(result.eligible, true);
});

test("rejects offline volunteer", () => {
  const result = evaluateVolunteerEligibility(
    donation,
    createVolunteer({
      status: "OFFLINE",
    }),
  );

  assert.ok(
    result.reasons.includes(
      "VOLUNTEER_NOT_AVAILABLE",
    ),
  );
});

test("rejects assigned volunteer", () => {
  const result = evaluateVolunteerEligibility(
    donation,
    createVolunteer({
      status: "ASSIGNED",
    }),
  );

  assert.equal(result.eligible, false);
});

test("rejects volunteer with insufficient capacity", () => {
  const result = evaluateVolunteerEligibility(
    donation,
    createVolunteer({
      capacity: 149,
    }),
  );

  assert.ok(
    result.reasons.includes(
      "VOLUNTEER_INSUFFICIENT_CAPACITY",
    ),
  );
});

test("accepts exact volunteer capacity", () => {
  const result = evaluateVolunteerEligibility(
    donation,
    createVolunteer({
      capacity: 150,
    }),
  );

  assert.equal(result.eligible, true);
});

test("reports multiple volunteer violations", () => {
  const result = evaluateVolunteerEligibility(
    donation,
    createVolunteer({
      status: "OFFLINE",
      capacity: 50,
    }),
  );

  assert.equal(result.reasons.length, 2);
});

test("accepts eligible NGO", () => {
  const result = evaluateNgoEligibility(
    donation,
    createNgo(),
  );

  assert.equal(result.eligible, true);
});

test("rejects inactive NGO", () => {
  const result = evaluateNgoEligibility(
    donation,
    createNgo({
      status: "INACTIVE",
    }),
  );

  assert.ok(
    result.reasons.includes("NGO_INACTIVE"),
  );
});

test("rejects incompatible food type", () => {
  const result = evaluateNgoEligibility(
    donation,
    createNgo({
      acceptedFoodTypes: ["NON_VEG"],
    }),
  );

  assert.ok(
    result.reasons.includes(
      "NGO_INCOMPATIBLE_FOOD_TYPE",
    ),
  );
});

test("rejects insufficient remaining NGO capacity", () => {
  const result = evaluateNgoEligibility(
    donation,
    createNgo({
      reservedCapacity: 300,
      remainingCapacity: 100,
    }),
  );

  assert.ok(
    result.reasons.includes(
      "NGO_INSUFFICIENT_CAPACITY",
    ),
  );
});

test("accepts exact remaining NGO capacity", () => {
  const result = evaluateNgoEligibility(
    donation,
    createNgo({
      reservedCapacity: 250,
      remainingCapacity: 150,
    }),
  );

  assert.equal(result.eligible, true);
});

test("reports multiple NGO violations", () => {
  const result = evaluateNgoEligibility(
    donation,
    createNgo({
      status: "INACTIVE",

      acceptedFoodTypes: ["NON_VEG"],

      reservedCapacity: 350,

      remainingCapacity: 50,
    }),
  );

  assert.equal(result.reasons.length, 3);
});

test("generic filter separates eligible candidates", () => {
  const volunteers = [
    createVolunteer({
      id: "V1",
    }),

    createVolunteer({
      id: "V2",
      capacity: 50,
    }),

    createVolunteer({
      id: "V3",
      status: "OFFLINE",
    }),
  ];

  const result = filterCandidates(
    volunteers,

    (volunteer) =>
      evaluateVolunteerEligibility(
        donation,
        volunteer,
      ),
  );

  assert.equal(result.eligible.length, 1);

  assert.equal(result.rejected.length, 2);

  assert.equal(result.eligible[0]?.id, "V1");
});

test("calculates correct combination reduction", () => {
  const result = calculateEligibilitySummary(
    5,
    5,
    2,
    2,
  );

  assert.equal(result.originalCombinations, 25);

  assert.equal(result.remainingCombinations, 4);

  assert.equal(result.eliminatedCombinations, 21);

  assert.equal(result.reductionPercentage, 84);
});

test("handles empty candidate sets", () => {
  const result = calculateEligibilitySummary(
    0,
    0,
    0,
    0,
  );

  assert.equal(result.reductionPercentage, 0);

  assert.equal(result.remainingCombinations, 0);
});

test("complete eligibility engine filters both entities", () => {
  const report = evaluateCandidateEligibility({
    donation,

    currentTime,

    volunteers: [
      createVolunteer({ id: "V1" }),

      createVolunteer({
        id: "V2",
        capacity: 50,
      }),
    ],

    ngos: [
      createNgo({ id: "N1" }),

      createNgo({
        id: "N2",
        status: "INACTIVE",
      }),
    ],
  });

  assert.equal(
    report.volunteers.eligible.length,
    1,
  );

  assert.equal(
    report.ngos.eligible.length,
    1,
  );

  assert.equal(
    report.summary.originalCombinations,
    4,
  );

  assert.equal(
    report.summary.remainingCombinations,
    1,
  );

  assert.equal(
    report.summary.reductionPercentage,
    75,
  );
});

test("invalid donation stops candidate evaluation", () => {
  const report = evaluateCandidateEligibility({
    donation: {
      ...donation,
      status: "REJECTED",
    },

    currentTime,

    volunteers: [createVolunteer()],

    ngos: [createNgo()],
  });

  assert.equal(
    report.donationEligibility.eligible,
    false,
  );

  assert.equal(
    report.volunteers.eligible.length,
    0,
  );

  assert.equal(
    report.ngos.eligible.length,
    0,
  );

  assert.equal(
    report.summary.remainingCombinations,
    0,
  );
});

test("handles no available volunteers", () => {
  const report = evaluateCandidateEligibility({
    donation,

    currentTime,

    volunteers: [],

    ngos: [createNgo()],
  });

  assert.equal(
    report.summary.remainingCombinations,
    0,
  );
});

test("handles no available NGOs", () => {
  const report = evaluateCandidateEligibility({
    donation,

    currentTime,

    volunteers: [createVolunteer()],

    ngos: [],
  });

  assert.equal(
    report.summary.remainingCombinations,
    0,
  );
});