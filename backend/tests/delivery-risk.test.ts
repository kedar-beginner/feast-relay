import test from "node:test";
import assert from "node:assert/strict";

import {
  calculateRequiredBufferMinutes,
  classifyDeliveryRisk,
  calculateRiskScore,
  assessDeliveryRisk,
} from "../src/modules/geospatial/delivery-risk.js";

import {
  DEFAULT_DELIVERY_RISK_CONFIG,
} from "../src/modules/geospatial/delivery-risk.config.js";

const baseInput = {
  currentTime: "2026-12-18T12:00:00.000Z",

  deliveryCompletedAt:
    "2026-12-18T12:50:00.000Z",

  deliveryDeadline:
    "2026-12-18T13:00:00.000Z",
};

test("uses minimum buffer for short deliveries", () => {
  assert.equal(
    calculateRequiredBufferMinutes(10),
    5,
  );
});

test("uses proportional buffer for long deliveries", () => {
  assert.equal(
    calculateRequiredBufferMinutes(100),
    20,
  );
});

test("handles zero duration", () => {
  assert.equal(
    calculateRequiredBufferMinutes(0),
    5,
  );
});

test("rejects negative duration", () => {
  assert.throws(
    () => calculateRequiredBufferMinutes(-5),
    RangeError,
  );
});

test("rejects invalid minimum buffer", () => {
  assert.throws(
    () =>
      calculateRequiredBufferMinutes(30, {
        ...DEFAULT_DELIVERY_RISK_CONFIG,
        minimumBufferMinutes: 0,
      }),
    RangeError,
  );
});

test("supports custom buffer configuration", () => {
  const result = calculateRequiredBufferMinutes(
    100,
    {
      ...DEFAULT_DELIVERY_RISK_CONFIG,
      proportionalBuffer: 0.35,
    },
  );

  assert.equal(result, 35);
});

test("classifies low risk", () => {
  assert.equal(
    classifyDeliveryRisk(3),
    "LOW",
  );
});

test("classifies exact low risk boundary", () => {
  assert.equal(
    classifyDeliveryRisk(2),
    "LOW",
  );
});

test("classifies moderate risk", () => {
  assert.equal(
    classifyDeliveryRisk(1.5),
    "MODERATE",
  );
});

test("classifies exact required buffer", () => {
  assert.equal(
    classifyDeliveryRisk(1),
    "MODERATE",
  );
});

test("classifies high risk", () => {
  assert.equal(
    classifyDeliveryRisk(0.75),
    "HIGH",
  );
});

test("classifies exact high risk boundary", () => {
  assert.equal(
    classifyDeliveryRisk(0.5),
    "HIGH",
  );
});

test("classifies critical risk", () => {
  assert.equal(
    classifyDeliveryRisk(0.2),
    "CRITICAL",
  );
});

test("classifies zero slack as critical", () => {
  assert.equal(
    classifyDeliveryRisk(0),
    "CRITICAL",
  );
});

test("classifies negative slack as infeasible", () => {
  assert.equal(
    classifyDeliveryRisk(-0.1),
    "INFEASIBLE",
  );
});

test("rejects invalid coverage ratios", () => {
  assert.throws(
    () => classifyDeliveryRisk(NaN),
    RangeError,
  );
});

test("risk score is zero for sufficient coverage", () => {
  assert.equal(calculateRiskScore(2), 0);
});

test("risk score is bounded below by zero", () => {
  assert.equal(calculateRiskScore(100), 0);
});

test("risk score is fifty at required buffer", () => {
  assert.equal(calculateRiskScore(1), 50);
});

test("risk score is seventy-five at half buffer", () => {
  assert.equal(calculateRiskScore(0.5), 75);
});

test("risk score is bounded above by one hundred", () => {
  assert.equal(calculateRiskScore(-5), 100);
});

test("calculates correct deadline slack", () => {
  const result = assessDeliveryRisk(baseInput);

  assert.equal(result.slackMinutes, 10);
  assert.equal(result.estimatedDurationMinutes, 50);
  assert.equal(result.timeUntilDeadlineMinutes, 60);
});

test("calculates correct relative slack", () => {
  const result = assessDeliveryRisk(baseInput);

  assert.equal(result.relativeSlack, 0.2);
});

test("recognizes assignment meeting required buffer", () => {
  const result = assessDeliveryRisk(baseInput);

  assert.equal(result.isFeasible, true);
  assert.equal(result.meetsRequiredBuffer, true);
  assert.equal(result.requiresIntervention, false);
  assert.equal(result.riskLevel, "MODERATE");
});

test("identifies feasible but high risk delivery", () => {
  const result = assessDeliveryRisk({
    ...baseInput,

    deliveryDeadline:
      "2026-12-18T12:55:00.000Z",
  });

  assert.equal(result.isFeasible, true);
  assert.equal(result.meetsRequiredBuffer, false);
  assert.equal(result.requiresIntervention, true);
  assert.equal(result.riskLevel, "HIGH");
  assert.equal(result.riskScore, 75);
});

test("identifies critical delivery", () => {
  const result = assessDeliveryRisk({
    ...baseInput,

    deliveryDeadline:
      "2026-12-18T12:51:00.000Z",
  });

  assert.equal(result.riskLevel, "CRITICAL");
  assert.equal(result.requiresIntervention, true);
});

test("identifies projected deadline violation", () => {
  const result = assessDeliveryRisk({
    ...baseInput,

    deliveryDeadline:
      "2026-12-18T12:45:00.000Z",
  });

  assert.equal(result.slackMinutes, -5);
  assert.equal(result.isFeasible, false);
  assert.equal(result.riskLevel, "INFEASIBLE");
  assert.equal(result.requiresIntervention, true);
});

test("handles delivery exactly at deadline", () => {
  const result = assessDeliveryRisk({
    ...baseInput,

    deliveryDeadline:
      baseInput.deliveryCompletedAt,
  });

  assert.equal(result.slackMinutes, 0);
  assert.equal(result.isFeasible, true);
  assert.equal(result.riskLevel, "CRITICAL");
});

test("handles already expired deadlines", () => {
  const result = assessDeliveryRisk({
    ...baseInput,

    deliveryDeadline:
      "2026-12-18T11:00:00.000Z",
  });

  assert.equal(result.isFeasible, false);
  assert.equal(result.riskLevel, "INFEASIBLE");
});

test("handles zero duration without division by zero", () => {
  const result = assessDeliveryRisk({
    ...baseInput,

    deliveryCompletedAt:
      baseInput.currentTime,
  });

  assert.equal(result.relativeSlack, null);

  assert.ok(
    Number.isFinite(result.riskScore),
  );
});

test("rejects completion before current time", () => {
  assert.throws(
    () =>
      assessDeliveryRisk({
        ...baseInput,

        deliveryCompletedAt:
          "2026-12-18T11:50:00.000Z",
      }),
    RangeError,
  );
});

test("rejects invalid deadline timestamp", () => {
  assert.throws(
    () =>
      assessDeliveryRisk({
        ...baseInput,
        deliveryDeadline: "invalid",
      }),
    RangeError,
  );
});

test("risk never increases with additional slack", () => {
  let previousScore = 100;

  for (let i = -20; i <= 100; i++) {
    const score = calculateRiskScore(i / 10);

    assert.ok(score <= previousScore);

    previousScore = score;
  }
});