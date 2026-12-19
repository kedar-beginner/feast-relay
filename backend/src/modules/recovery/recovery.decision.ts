import {
  parseTimestamp,
  MILLISECONDS_PER_MINUTE,
} from "../../utils/time.js";

import {
  calculateRequiredBufferMinutes,
} from "../geospatial/delivery-risk.js";

import {
  hasAcceptanceTimedOut,
} from "../assignments/assignment.lifecycle.js";

import {
  DEFAULT_RECOVERY_CONFIG,
} from "./recovery.config.js";

import type {
  RecoveryConfig,
  RecoveryDecision,
  RecoveryReason,
  RecoveryDecisionInput,
  RecoveryDecisionResult,
} from "./recovery.types.js";

function validateRecoveryConfig(
  config: RecoveryConfig,
): void {
  if (
    !Number.isSafeInteger(
      config.maxAutomaticRecoveryAttempts,
    ) ||
    config.maxAutomaticRecoveryAttempts < 0
  ) {
    throw new RangeError(
      "Maximum recovery attempts must be a non-negative integer",
    );
  }

  const handlingTimes = [
    config.travelTime.pickupHandlingMinutes,

    config.travelTime.deliveryHandlingMinutes,
  ];

  if (
    handlingTimes.some(
      (value) =>
        !Number.isFinite(value) ||
        value < 0,
    )
  ) {
    throw new RangeError(
      "Handling times must be non-negative finite numbers",
    );
  }
}

export function calculateRemainingMinutes(
  currentTime: string,

  deliveryDeadline: string,
): number {
  const currentMs = parseTimestamp(
    currentTime,
  );

  const deadlineMs = parseTimestamp(
    deliveryDeadline,
  );

  return (
    (deadlineMs - currentMs) /
    MILLISECONDS_PER_MINUTE
  );
}

export function calculateMinimumRescueMinutes(
  currentTime: string,

  pickupAvailableAt: string,

  config: RecoveryConfig =
    DEFAULT_RECOVERY_CONFIG,
): number {
  validateRecoveryConfig(config);

  const currentMs = parseTimestamp(
    currentTime,
  );

  const pickupMs = parseTimestamp(
    pickupAvailableAt,
  );

  const waitingMinutes =
    Math.max(
      0,
      pickupMs - currentMs,
    ) / MILLISECONDS_PER_MINUTE;

  const {
    pickupHandlingMinutes,

    deliveryHandlingMinutes,
  } = config.travelTime;

  return (
    waitingMinutes +
    pickupHandlingMinutes +
    deliveryHandlingMinutes
  );
}

export function calculateMinimumPreferredMinutes(
  minimumRescueMinutes: number,

  config: RecoveryConfig =
    DEFAULT_RECOVERY_CONFIG,
): number {
  const bufferMinutes =
    calculateRequiredBufferMinutes(
      minimumRescueMinutes,

      config.deliveryRisk,
    );

  return minimumRescueMinutes + bufferMinutes;
}

export function evaluateRecoveryDecision(
  input: RecoveryDecisionInput,

  config: RecoveryConfig =
    DEFAULT_RECOVERY_CONFIG,
): RecoveryDecisionResult {
  validateRecoveryConfig(config);

  const {
    donation,

    assignment,

    recoveryAttempts,

    currentTime,
  } = input;

  if (
    donation.id !== assignment.donationId
  ) {
    throw new Error(
      "Assignment does not belong to this donation",
    );
  }

  if (
    !Number.isSafeInteger(recoveryAttempts) ||
    recoveryAttempts < 0
  ) {
    throw new RangeError(
      "Recovery attempts must be a non-negative integer",
    );
  }

  const remainingMinutes =
    calculateRemainingMinutes(
      currentTime,

      donation.deliveryDeadline,
    );

  const minimumRescueMinutes =
    calculateMinimumRescueMinutes(
      currentTime,

      donation.pickupAvailableAt,

      config,
    );

  const minimumPreferredMinutes =
    calculateMinimumPreferredMinutes(
      minimumRescueMinutes,

      config,
    );

  const remainingAttempts = Math.max(
    0,

    config.maxAutomaticRecoveryAttempts -
      recoveryAttempts,
  );

  const lastEvent =
    assignment.history.at(-1);

  const failureReason =
    lastEvent?.reasonCode ?? null;

  function buildResult(
    decision: RecoveryDecision,

    reason: RecoveryReason,
  ): RecoveryDecisionResult {
    return {
      donationId: donation.id,

      assignmentId: assignment.id,

      decision,

      reason,

      failureReason,

      shouldSearchReplacement:
        decision === "SEARCH_REPLACEMENT",

      requiresManualIntervention:
        decision === "MANUAL_INTERVENTION" ||
        decision === "RETRY_LIMIT_REACHED",

      remainingMinutes,

      minimumRescueMinutes,

      minimumPreferredMinutes,

      recoveryAttempts,

      remainingAttempts,

      evaluatedAt: currentTime,
    };
  }

  // Completed rescues require no recovery.

  if (
    assignment.status === "DELIVERED" ||
    donation.status === "DELIVERED"
  ) {
    return buildResult(
      "NO_ACTION",

      "DELIVERY_ALREADY_COMPLETED",
    );
  }

  // Preserve custody after pickup.

  if (
    assignment.status === "EXCEPTION"
  ) {
    return buildResult(
      "MANUAL_INTERVENTION",

      "POST_PICKUP_EXCEPTION",
    );
  }

  if (assignment.status === "FAILED") {
    return buildResult(
      "MANUAL_INTERVENTION",

      "FAILED_AFTER_PICKUP",
    );
  }

  if (
    assignment.status === "PICKED_UP" ||
    assignment.status === "IN_TRANSIT"
  ) {
    if (remainingMinutes <= 0) {
      return buildResult(
        "MANUAL_INTERVENTION",

        "DELIVERY_DEADLINE_PASSED",
      );
    }

    return buildResult(
      "NO_ACTION",

      "ASSIGNMENT_STILL_ACTIVE",
    );
  }

  // An unanswered assignment must be released
  // before a replacement can be created.

  if (assignment.status === "ASSIGNED") {
    if (
      hasAcceptanceTimedOut(
        assignment,

        currentTime,
      )
    ) {
      return buildResult(
        "MANUAL_INTERVENTION",

        "ACCEPTANCE_TIMEOUT_PENDING",
      );
    }

    return buildResult(
      "AWAIT_RESPONSE",

      "ASSIGNMENT_STILL_ACTIVE",
    );
  }

  // Accepted assignments retain their resources.

  if (assignment.status === "ACCEPTED") {
    if (remainingMinutes <= 0) {
      return buildResult(
        "MANUAL_INTERVENTION",

        "DELIVERY_DEADLINE_PASSED",
      );
    }

    return buildResult(
      "NO_ACTION",

      "ASSIGNMENT_STILL_ACTIVE",
    );
  }

  // Never recover a withdrawn donation.

  if (
    failureReason === "DONOR_CANCELLED"
  ) {
    return buildResult(
      "NO_ACTION",

      "DONOR_WITHDRAWAL",
    );
  }

  // Deadline-based pruning.

  if (
    remainingMinutes <= 0 ||
    donation.status === "EXPIRED"
  ) {
    return buildResult(
      "DEADLINE_EXPIRED",

      "DELIVERY_DEADLINE_PASSED",
    );
  }

  // Only released donations can be reconsidered.

  if (donation.status !== "AVAILABLE") {
    return buildResult(
      "NO_ACTION",

      "DONATION_UNAVAILABLE",
    );
  }

  // Prevent repeated recovery loops.

  if (
    recoveryAttempts >=
    config.maxAutomaticRecoveryAttempts
  ) {
    return buildResult(
      "RETRY_LIMIT_REACHED",

      "MAXIMUM_ATTEMPTS_REACHED",
    );
  }

  // No route can satisfy the deadline.

  if (
    remainingMinutes < minimumRescueMinutes
  ) {
    return buildResult(
      "MANUAL_INTERVENTION",

      "INSUFFICIENT_TIME",
    );
  }

  // No route can satisfy our preferred buffer.

  if (
    remainingMinutes < minimumPreferredMinutes
  ) {
    return buildResult(
      "MANUAL_INTERVENTION",

      "INSUFFICIENT_BUFFER",
    );
  }

  // Eligible pre-pickup failure scenarios.

  switch (assignment.status) {
    case "REJECTED":
      return buildResult(
        "SEARCH_REPLACEMENT",

        "VOLUNTEER_REJECTED",
      );

    case "CANCELLED":
      return buildResult(
        "SEARCH_REPLACEMENT",

        "ASSIGNMENT_CANCELLED",
      );

    case "TIMED_OUT":
      return buildResult(
        "SEARCH_REPLACEMENT",

        "ACCEPTANCE_TIMED_OUT",
      );

    default:
      return buildResult(
        "NO_ACTION",

        "DONATION_UNAVAILABLE",
      );
  }
}