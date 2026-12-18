import {
  parseTimestamp,
  MILLISECONDS_PER_MINUTE,
} from "../../utils/time.js";

import {
  DEFAULT_DELIVERY_RISK_CONFIG,
} from "./delivery-risk.config.js";

import type {
  DeliveryRiskAssessment,
  DeliveryRiskConfig,
  DeliveryRiskInput,
  DeliveryRiskLevel,
} from "./geospatial.types.js";

function validateRiskConfig(
  config: DeliveryRiskConfig,
): void {
  const {
    minimumBufferMinutes,
    proportionalBuffer,
    lowRiskCoverage,
    highRiskCoverage,
  } = config;

  if (
    !Number.isFinite(minimumBufferMinutes) ||
    minimumBufferMinutes <= 0
  ) {
    throw new RangeError(
      "Minimum buffer must be positive",
    );
  }

  if (
    !Number.isFinite(proportionalBuffer) ||
    proportionalBuffer < 0
  ) {
    throw new RangeError(
      "Proportional buffer cannot be negative",
    );
  }

  if (
    !Number.isFinite(lowRiskCoverage) ||
    lowRiskCoverage <= 1
  ) {
    throw new RangeError(
      "Low risk coverage must be greater than 1",
    );
  }

  if (
    !Number.isFinite(highRiskCoverage) ||
    highRiskCoverage <= 0 ||
    highRiskCoverage >= 1
  ) {
    throw new RangeError(
      "High risk coverage must be between 0 and 1",
    );
  }
}

export function calculateRequiredBufferMinutes(
  estimatedDurationMinutes: number,

  config: DeliveryRiskConfig =
    DEFAULT_DELIVERY_RISK_CONFIG,
): number {
  validateRiskConfig(config);

  if (
    !Number.isFinite(estimatedDurationMinutes) ||
    estimatedDurationMinutes < 0
  ) {
    throw new RangeError(
      "Estimated duration must be non-negative",
    );
  }

  const proportionalMinutes =
    estimatedDurationMinutes *
    config.proportionalBuffer;

  if (!Number.isFinite(proportionalMinutes)) {
    throw new RangeError(
      "Calculated buffer is too large",
    );
  }

  return Math.max(
    config.minimumBufferMinutes,
    proportionalMinutes,
  );
}

export function classifyDeliveryRisk(
  bufferCoverageRatio: number,

  config: DeliveryRiskConfig =
    DEFAULT_DELIVERY_RISK_CONFIG,
): DeliveryRiskLevel {
  validateRiskConfig(config);

  if (!Number.isFinite(bufferCoverageRatio)) {
    throw new RangeError(
      "Buffer coverage ratio must be finite",
    );
  }

  if (bufferCoverageRatio < 0) {
    return "INFEASIBLE";
  }

  if (
    bufferCoverageRatio <
    config.highRiskCoverage
  ) {
    return "CRITICAL";
  }

  if (bufferCoverageRatio < 1) {
    return "HIGH";
  }

  if (
    bufferCoverageRatio <
    config.lowRiskCoverage
  ) {
    return "MODERATE";
  }

  return "LOW";
}

export function calculateRiskScore(
  bufferCoverageRatio: number,

  config: DeliveryRiskConfig =
    DEFAULT_DELIVERY_RISK_CONFIG,
): number {
  validateRiskConfig(config);

  if (!Number.isFinite(bufferCoverageRatio)) {
    throw new RangeError(
      "Buffer coverage ratio must be finite",
    );
  }

  const normalizedRisk =
    1 -
    bufferCoverageRatio /
      config.lowRiskCoverage;

  const boundedRisk = Math.max(
    0,
    Math.min(1, normalizedRisk),
  );

  return boundedRisk * 100;
}

export function assessDeliveryRisk(
  input: DeliveryRiskInput,

  config: DeliveryRiskConfig =
    DEFAULT_DELIVERY_RISK_CONFIG,
): DeliveryRiskAssessment {
  const currentTimeMs = parseTimestamp(
    input.currentTime,
  );

  const deadlineMs = parseTimestamp(
    input.deliveryDeadline,
  );

  const deliveryCompletedMs = parseTimestamp(
    input.deliveryCompletedAt,
  );

  if (deliveryCompletedMs < currentTimeMs) {
    throw new RangeError(
      "Estimated completion cannot precede current time",
    );
  }

  const estimatedDurationMinutes =
    (deliveryCompletedMs - currentTimeMs) /
    MILLISECONDS_PER_MINUTE;

  const timeUntilDeadlineMinutes =
    (deadlineMs - currentTimeMs) /
    MILLISECONDS_PER_MINUTE;

  const slackMinutes =
    (deadlineMs - deliveryCompletedMs) /
    MILLISECONDS_PER_MINUTE;

  const relativeSlack =
    estimatedDurationMinutes > 0
      ? slackMinutes / estimatedDurationMinutes
      : null;

  const requiredBufferMinutes =
    calculateRequiredBufferMinutes(
      estimatedDurationMinutes,
      config,
    );

  const bufferCoverageRatio =
    slackMinutes / requiredBufferMinutes;

  const riskLevel = classifyDeliveryRisk(
    bufferCoverageRatio,
    config,
  );

  const riskScore = calculateRiskScore(
    bufferCoverageRatio,
    config,
  );

  const isFeasible = slackMinutes >= 0;

  const meetsRequiredBuffer =
    slackMinutes >= requiredBufferMinutes;

  const requiresIntervention =
    !meetsRequiredBuffer;

  return {
    isFeasible,

    meetsRequiredBuffer,

    requiresIntervention,

    estimatedDurationMinutes,

    timeUntilDeadlineMinutes,

    slackMinutes,

    relativeSlack,

    requiredBufferMinutes,

    bufferCoverageRatio,

    riskLevel,

    riskScore,
  };
}