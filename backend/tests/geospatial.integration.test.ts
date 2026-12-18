import test from "node:test";
import assert from "node:assert/strict";

import {
  estimateRescueTime,
} from "../src/modules/geospatial/travel-time.js";

import {
  assessDeliveryRisk,
} from "../src/modules/geospatial/delivery-risk.js";

import {
  DEFAULT_TRAVEL_TIME_CONFIG,
} from "../src/modules/geospatial/travel-time.config.js";

import type {
  RescueTimeInput,
} from "../src/modules/geospatial/geospatial.types.js";

const input: RescueTimeInput = {
  volunteer: {
    latitude: 26.182,
    longitude: 91.75,
  },

  pickup: {
    latitude: 26.185,
    longitude: 91.746,
  },

  ngo: {
    latitude: 26.175,
    longitude: 91.72,
  },

  vehicleType: "BIKE",

  currentTime: "2026-12-18T12:00:00.000Z",

  pickupAvailableAt:
    "2026-12-18T12:10:00.000Z",
};

test("complete rescue is feasible with generous deadline", () => {
  const estimate = estimateRescueTime(input);

  const risk = assessDeliveryRisk({
    currentTime: input.currentTime,

    deliveryDeadline:
      "2026-12-18T13:00:00.000Z",

    deliveryCompletedAt:
      estimate.deliveryCompletedAt,
  });

  assert.equal(risk.isFeasible, true);
  assert.equal(risk.riskLevel, "LOW");
  assert.equal(risk.requiresIntervention, false);
});

test("complete rescue detects impossible deadline", () => {
  const estimate = estimateRescueTime(input);

  const risk = assessDeliveryRisk({
    currentTime: input.currentTime,

    deliveryDeadline:
      "2026-12-18T12:15:00.000Z",

    deliveryCompletedAt:
      estimate.deliveryCompletedAt,
  });

  assert.equal(risk.isFeasible, false);
  assert.equal(risk.riskLevel, "INFEASIBLE");
});

test("slower vehicle results in lower deadline slack", () => {
  const bike = estimateRescueTime(input);

  const bicycle = estimateRescueTime({
    ...input,
    vehicleType: "BICYCLE",
  });

  const deadline = "2026-12-18T12:40:00.000Z";

  const bikeRisk = assessDeliveryRisk({
    currentTime: input.currentTime,

    deliveryDeadline: deadline,

    deliveryCompletedAt:
      bike.deliveryCompletedAt,
  });

  const bicycleRisk = assessDeliveryRisk({
    currentTime: input.currentTime,

    deliveryDeadline: deadline,

    deliveryCompletedAt:
      bicycle.deliveryCompletedAt,
  });

  assert.ok(
    bikeRisk.slackMinutes >
      bicycleRisk.slackMinutes,
  );
});

test("congestion increases delivery risk", () => {
  const normal = estimateRescueTime(input);

  const congested = estimateRescueTime(
    input,
    {
      ...DEFAULT_TRAVEL_TIME_CONFIG,

      vehicleSpeedsKmph: {
        ...DEFAULT_TRAVEL_TIME_CONFIG
          .vehicleSpeedsKmph,

        BIKE: 10,
      },
    },
  );

  const deadline = "2026-12-18T12:40:00.000Z";

  const normalRisk = assessDeliveryRisk({
    currentTime: input.currentTime,

    deliveryDeadline: deadline,

    deliveryCompletedAt:
      normal.deliveryCompletedAt,
  });

  const congestedRisk = assessDeliveryRisk({
    currentTime: input.currentTime,

    deliveryDeadline: deadline,

    deliveryCompletedAt:
      congested.deliveryCompletedAt,
  });

  assert.ok(
    congestedRisk.riskScore >
      normalRisk.riskScore,
  );

  assert.equal(normalRisk.isFeasible, true);
  assert.equal(congestedRisk.isFeasible, false);
});

test("delayed food readiness reduces deadline slack", () => {
  const normal = estimateRescueTime(input);

  const delayed = estimateRescueTime({
    ...input,

    pickupAvailableAt:
      "2026-12-18T12:30:00.000Z",
  });

  const deadline = "2026-12-18T13:00:00.000Z";

  const normalRisk = assessDeliveryRisk({
    currentTime: input.currentTime,

    deliveryDeadline: deadline,

    deliveryCompletedAt:
      normal.deliveryCompletedAt,
  });

  const delayedRisk = assessDeliveryRisk({
    currentTime: input.currentTime,

    deliveryDeadline: deadline,

    deliveryCompletedAt:
      delayed.deliveryCompletedAt,
  });

  assert.ok(
    delayedRisk.slackMinutes <
      normalRisk.slackMinutes,
  );
});