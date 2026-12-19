import test from "node:test";

import assert from "node:assert/strict";

import {
  calculateRemainingMinutes,
  calculateMinimumRescueMinutes,
  calculateMinimumPreferredMinutes,
  evaluateRecoveryDecision,
} from "../src/modules/recovery/recovery.decision.js";

import {
  DEFAULT_RECOVERY_CONFIG,
} from "../src/modules/recovery/recovery.config.js";

import type {
  RecoveryDecisionInput,
} from "../src/modules/recovery/recovery.types.js";

import type {
  AssignmentStatus,
  AssignmentReasonCode,
} from "../src/modules/assignments/assignment.types.js";

const now =
  "2026-12-19T12:00:00.000Z";

const deadline =
  "2026-12-19T13:00:00.000Z";

function createInput(
  status: AssignmentStatus = "CANCELLED",

  reasonCode: AssignmentReasonCode | null =
    "VEHICLE_BREAKDOWN",
): RecoveryDecisionInput {
  return {
    currentTime: now,

    recoveryAttempts: 0,

    donation: {
      id: "D1",

      status: "AVAILABLE",

      pickupAvailableAt: now,

      deliveryDeadline: deadline,
    },

    assignment: {
      id: "A1",

      donationId: "D1",

      volunteerId: "V1",

      ngoId: "N1",

      status,

      acceptanceDeadline:
        "2026-12-19T12:05:00.000Z",

      history: [
        {
          id: "E1",

          fromStatus: "ASSIGNED",

          toStatus: status,

          actor: "SYSTEM",

          timestamp: now,

          reasonCode,
        },
      ],
    },
  };
}

test("calculates remaining delivery window", () => {
  assert.equal(
    calculateRemainingMinutes(now, deadline),
    60,
  );
});

test("preserves negative remaining time", () => {
  assert.equal(
    calculateRemainingMinutes(
      now,

      "2026-12-19T11:45:00.000Z",
    ),

    -15,
  );
});

test("calculates minimum rescue duration", () => {
  assert.equal(
    calculateMinimumRescueMinutes(
      now,
      now,
    ),

    10,
  );
});

test("includes unavoidable food readiness delay", () => {
  assert.equal(
    calculateMinimumRescueMinutes(
      now,

      "2026-12-19T12:10:00.000Z",
    ),

    20,
  );
});

test("ignores past food availability", () => {
  assert.equal(
    calculateMinimumRescueMinutes(
      now,

      "2026-12-19T11:30:00.000Z",
    ),

    10,
  );
});

test("calculates minimum preferred duration", () => {
  assert.equal(
    calculateMinimumPreferredMinutes(10),
    15,
  );
});

test("supports proportional recovery buffer", () => {
  assert.equal(
    calculateMinimumPreferredMinutes(50),
    60,
  );
});

test("rejected assignment triggers replacement search", () => {
  const result = evaluateRecoveryDecision(
    createInput(
      "REJECTED",

      "VOLUNTEER_DECLINED",
    ),
  );

  assert.equal(
    result.decision,
    "SEARCH_REPLACEMENT",
  );

  assert.equal(
    result.reason,
    "VOLUNTEER_REJECTED",
  );
});

test("cancelled assignment triggers recovery", () => {
  const result = evaluateRecoveryDecision(
    createInput(),
  );

  assert.equal(
    result.shouldSearchReplacement,
    true,
  );

  assert.equal(
    result.failureReason,
    "VEHICLE_BREAKDOWN",
  );
});

test("timed out assignment triggers recovery", () => {
  const result = evaluateRecoveryDecision(
    createInput(
      "TIMED_OUT",

      "ACCEPTANCE_TIMEOUT",
    ),
  );

  assert.equal(
    result.decision,
    "SEARCH_REPLACEMENT",
  );

  assert.equal(
    result.reason,
    "ACCEPTANCE_TIMED_OUT",
  );
});

test("active assignment awaits response", () => {
  const result = evaluateRecoveryDecision(
    createInput("ASSIGNED", null),
  );

  assert.equal(
    result.decision,
    "AWAIT_RESPONSE",
  );
});

test("unprocessed timeout cannot start replacement", () => {
  const input = createInput(
    "ASSIGNED",
    null,
  );

  const result = evaluateRecoveryDecision({
    ...input,

    currentTime:
      "2026-12-19T12:06:00.000Z",
  });

  assert.equal(
    result.reason,
    "ACCEPTANCE_TIMEOUT_PENDING",
  );

  assert.equal(
    result.shouldSearchReplacement,
    false,
  );
});

test("accepted assignment retains resources", () => {
  const result = evaluateRecoveryDecision(
    createInput("ACCEPTED", null),
  );

  assert.equal(result.decision, "NO_ACTION");
});

test("completed assignment requires no recovery", () => {
  const result = evaluateRecoveryDecision(
    createInput("DELIVERED", null),
  );

  assert.equal(
    result.reason,
    "DELIVERY_ALREADY_COMPLETED",
  );
});

test("post-pickup exception requires intervention", () => {
  const result = evaluateRecoveryDecision(
    createInput(
      "EXCEPTION",

      "VEHICLE_BREAKDOWN",
    ),
  );

  assert.equal(
    result.decision,
    "MANUAL_INTERVENTION",
  );

  assert.equal(
    result.requiresManualIntervention,
    true,
  );
});

test("in-transit assignment is not automatically reassigned", () => {
  const result = evaluateRecoveryDecision(
    createInput("IN_TRANSIT", null),
  );

  assert.equal(
    result.shouldSearchReplacement,
    false,
  );
});

test("donor withdrawal prevents recovery", () => {
  const result = evaluateRecoveryDecision(
    createInput(
      "CANCELLED",

      "DONOR_CANCELLED",
    ),
  );

  assert.equal(
    result.decision,
    "NO_ACTION",
  );

  assert.equal(
    result.reason,
    "DONOR_WITHDRAWAL",
  );
});

test("expired donation prevents automatic recovery", () => {
  const input = createInput();

  const result = evaluateRecoveryDecision({
    ...input,

    currentTime:
      "2026-12-19T13:10:00.000Z",
  });

  assert.equal(
    result.decision,
    "DEADLINE_EXPIRED",
  );

  assert.equal(
    result.remainingMinutes,
    -10,
  );
});

test("prevents recovery of unavailable donation", () => {
  const input = createInput();

  const result = evaluateRecoveryDecision({
    ...input,

    donation: {
      ...input.donation,

      status: "ASSIGNED",
    },
  });

  assert.equal(
    result.reason,
    "DONATION_UNAVAILABLE",
  );
});

test("prevents search with insufficient handling time", () => {
  const input = createInput();

  const result = evaluateRecoveryDecision({
    ...input,

    donation: {
      ...input.donation,

      deliveryDeadline:
        "2026-12-19T12:08:00.000Z",
    },
  });

  assert.equal(
    result.reason,
    "INSUFFICIENT_TIME",
  );

  assert.equal(
    result.shouldSearchReplacement,
    false,
  );
});

test("detects insufficient preferred buffer", () => {
  const input = createInput();

  const result = evaluateRecoveryDecision({
    ...input,

    donation: {
      ...input.donation,

      deliveryDeadline:
        "2026-12-19T12:12:00.000Z",
    },
  });

  assert.equal(
    result.reason,
    "INSUFFICIENT_BUFFER",
  );
});

test("allows search at exact minimum preferred duration", () => {
  const input = createInput();

  const result = evaluateRecoveryDecision({
    ...input,

    donation: {
      ...input.donation,

      deliveryDeadline:
        "2026-12-19T12:15:00.000Z",
    },
  });

  assert.equal(
    result.decision,
    "SEARCH_REPLACEMENT",
  );
});

test("prevents automatic retries after attempt limit", () => {
  const result = evaluateRecoveryDecision({
    ...createInput(),

    recoveryAttempts: 3,
  });

  assert.equal(
    result.decision,
    "RETRY_LIMIT_REACHED",
  );

  assert.equal(result.remainingAttempts, 0);
});

test("calculates remaining attempts correctly", () => {
  const result = evaluateRecoveryDecision({
    ...createInput(),

    recoveryAttempts: 1,
  });

  assert.equal(result.remainingAttempts, 2);
});

test("supports disabling automatic recovery", () => {
  const result = evaluateRecoveryDecision(
    createInput(),

    {
      ...DEFAULT_RECOVERY_CONFIG,

      maxAutomaticRecoveryAttempts: 0,
    },
  );

  assert.equal(
    result.decision,
    "RETRY_LIMIT_REACHED",
  );
});

test("rejects negative recovery attempts", () => {
  assert.throws(
    () =>
      evaluateRecoveryDecision({
        ...createInput(),

        recoveryAttempts: -1,
      }),

    RangeError,
  );
});

test("rejects inconsistent donation and assignment IDs", () => {
  const input = createInput();

  assert.throws(
    () =>
      evaluateRecoveryDecision({
        ...input,

        donation: {
          ...input.donation,

          id: "D999",
        },
      }),

    /does not belong/,
  );
});

test("rejects invalid recovery configuration", () => {
  assert.throws(
    () =>
      evaluateRecoveryDecision(
        createInput(),

        {
          ...DEFAULT_RECOVERY_CONFIG,

          maxAutomaticRecoveryAttempts: -2,
        },
      ),

    RangeError,
  );
});

test("preserves post-pickup exception after deadline", () => {
  const input = createInput(
    "EXCEPTION",

    "VEHICLE_BREAKDOWN",
  );

  const result = evaluateRecoveryDecision({
    ...input,

    currentTime:
      "2026-12-19T14:00:00.000Z",
  });

  assert.equal(
    result.reason,
    "POST_PICKUP_EXCEPTION",
  );

  assert.equal(
    result.requiresManualIntervention,
    true,
  );
});

test("produces deterministic recovery decisions", () => {
  const input = createInput();

  const first =
    evaluateRecoveryDecision(input);

  const second =
    evaluateRecoveryDecision(input);

  assert.deepEqual(first, second);
});