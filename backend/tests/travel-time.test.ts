import test from "node:test";
import assert from "node:assert/strict";

import {
  estimateRoadDistanceKm,
  calculateTravelTimeMinutes,
  calculateWaitingTimeMinutes,
  estimateRescueTime,
} from "../src/modules/geospatial/travel-time.js";

import {
  DEFAULT_TRAVEL_TIME_CONFIG,
} from "../src/modules/geospatial/travel-time.config.js";

import type {
  RescueTimeInput,
} from "../src/modules/geospatial/geospatial.types.js";

const origin = {
  latitude: 0,
  longitude: 0,
};

const baseInput: RescueTimeInput = {
  volunteer: origin,

  pickup: origin,

  ngo: origin,

  vehicleType: "BIKE",

  currentTime: "2026-12-18T12:00:00.000Z",

  pickupAvailableAt: "2026-12-18T12:00:00.000Z",
};

function assertApproximatelyEqual(
  actual: number,
  expected: number,
  tolerance: number = 0.000001,
): void {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `Expected ${expected}, received ${actual}`,
  );
}

test("estimates road distance using default multiplier", () => {
  assertApproximatelyEqual(
    estimateRoadDistanceKm(10),
    13,
  );
});

test("supports custom road distance multiplier", () => {
  assertApproximatelyEqual(
    estimateRoadDistanceKm(10, 1.5),
    15,
  );
});

test("returns zero road distance for zero distance", () => {
  assert.equal(estimateRoadDistanceKm(0), 0);
});

test("rejects negative geographical distance", () => {
  assert.throws(
    () => estimateRoadDistanceKm(-10),
    RangeError,
  );
});

test("rejects multiplier smaller than one", () => {
  assert.throws(
    () => estimateRoadDistanceKm(10, 0.8),
    RangeError,
  );
});

test("calculates bike travel time", () => {
  assertApproximatelyEqual(
    calculateTravelTimeMinutes(10, "BIKE"),
    20,
  );
});

test("calculates bicycle travel time", () => {
  assertApproximatelyEqual(
    calculateTravelTimeMinutes(10, "BICYCLE"),
    50,
  );
});

test("calculates car travel time", () => {
  assertApproximatelyEqual(
    calculateTravelTimeMinutes(10, "CAR"),
    24,
  );
});

test("returns zero travel time for zero distance", () => {
  assert.equal(
    calculateTravelTimeMinutes(0, "VAN"),
    0,
  );
});

test("rejects negative road distance", () => {
  assert.throws(
    () => calculateTravelTimeMinutes(-5, "BIKE"),
    RangeError,
  );
});

test("rejects zero vehicle speed", () => {
  const config = {
    ...DEFAULT_TRAVEL_TIME_CONFIG,

    vehicleSpeedsKmph: {
      ...DEFAULT_TRAVEL_TIME_CONFIG.vehicleSpeedsKmph,
      BIKE: 0,
    },
  };

  assert.throws(
    () =>
      calculateTravelTimeMinutes(
        10,
        "BIKE",
        config,
      ),
    RangeError,
  );
});

test("calculates waiting time for early arrival", () => {
  const result = calculateWaitingTimeMinutes(
    "2026-12-18T12:00:00.000Z",
    "2026-12-18T12:15:00.000Z",
  );

  assert.equal(result, 15);
});

test("returns zero waiting time for late arrival", () => {
  const result = calculateWaitingTimeMinutes(
    "2026-12-18T12:30:00.000Z",
    "2026-12-18T12:15:00.000Z",
  );

  assert.equal(result, 0);
});

test("returns zero waiting time for simultaneous arrival", () => {
  const result = calculateWaitingTimeMinutes(
    "2026-12-18T12:00:00.000Z",
    "2026-12-18T12:00:00.000Z",
  );

  assert.equal(result, 0);
});

test("handles waiting time across midnight", () => {
  const result = calculateWaitingTimeMinutes(
    "2026-12-18T23:50:00.000Z",
    "2026-12-19T00:10:00.000Z",
  );

  assert.equal(result, 20);
});

test("handles timestamps with different timezone offsets", () => {
  const result = calculateWaitingTimeMinutes(
    "2026-12-18T12:00:00.000Z",
    "2026-12-18T17:45:00+05:30",
  );

  assert.equal(result, 15);
});

test("rejects invalid timestamps", () => {
  assert.throws(
    () =>
      calculateWaitingTimeMinutes(
        "invalid-date",
        "2026-12-18T12:00:00.000Z",
      ),
    RangeError,
  );
});

test("includes handling time when all locations match", () => {
  const result = estimateRescueTime(baseInput);

  assert.equal(result.totalTravelMinutes, 0);
  assert.equal(result.waitingMinutes, 0);
  assert.equal(result.totalDurationMinutes, 10);
});

test("includes waiting time in complete rescue duration", () => {
  const result = estimateRescueTime({
    ...baseInput,

    pickupAvailableAt:
      "2026-12-18T12:20:00.000Z",
  });

  assert.equal(result.waitingMinutes, 20);
  assert.equal(result.totalDurationMinutes, 30);
});

test("calculates correct delivery completion timestamp", () => {
  const result = estimateRescueTime(baseInput);

  assert.equal(
    result.deliveryCompletedAt,
    "2026-12-18T12:10:00.000Z",
  );
});

test("supports custom handling times", () => {
  const result = estimateRescueTime(
    baseInput,

    {
      ...DEFAULT_TRAVEL_TIME_CONFIG,

      pickupHandlingMinutes: 10,

      deliveryHandlingMinutes: 15,
    },
  );

  assert.equal(result.totalDurationMinutes, 25);
});

test("rejects negative handling time", () => {
  assert.throws(
    () =>
      estimateRescueTime(baseInput, {
        ...DEFAULT_TRAVEL_TIME_CONFIG,
        pickupHandlingMinutes: -5,
      }),
    RangeError,
  );
});

test("calculates travel time for non-zero distances", () => {
  const result = estimateRescueTime({
    ...baseInput,

    pickup: {
      latitude: 0,
      longitude: 0.01,
    },

    ngo: {
      latitude: 0,
      longitude: 0.02,
    },
  });

  const expectedDistanceKm = 2.2238985;

  assertApproximatelyEqual(
    result.geographicalDistanceKm,
    expectedDistanceKm,
    0.0001,
  );

  assertApproximatelyEqual(
    result.estimatedRoadDistanceKm,
    expectedDistanceKm * 1.3,
    0.0001,
  );

  assertApproximatelyEqual(
    result.totalDurationMinutes,
    15.782136,
    0.001,
  );
});

test("faster vehicles reduce travel duration", () => {
  const input = {
    ...baseInput,

    pickup: {
      latitude: 0.01,
      longitude: 0,
    },
  };

  const bicycle = estimateRescueTime({
    ...input,
    vehicleType: "BICYCLE",
  });

  const bike = estimateRescueTime({
    ...input,
    vehicleType: "BIKE",
  });

  assert.ok(
    bike.totalDurationMinutes <
      bicycle.totalDurationMinutes,
  );
});

test("returns deterministic results for identical input", () => {
  const first = estimateRescueTime(baseInput);

  const second = estimateRescueTime(baseInput);

  assert.deepEqual(first, second);
});

test("maintains chronological order of rescue events", () => {
  const result = estimateRescueTime({
    ...baseInput,

    pickup: {
      latitude: 0.01,
      longitude: 0.01,
    },

    ngo: {
      latitude: 0.02,
      longitude: 0.02,
    },
  });

  assert.ok(
    Date.parse(result.pickupArrivalAt) <=
      Date.parse(result.pickupCompletedAt),
  );

  assert.ok(
    Date.parse(result.pickupCompletedAt) <=
      Date.parse(result.ngoArrivalAt),
  );

  assert.ok(
    Date.parse(result.ngoArrivalAt) <=
      Date.parse(result.deliveryCompletedAt),
  );
});