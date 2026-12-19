import test from "node:test";
import assert from "node:assert/strict";

import {
  canTransitionAssignment,
  validateAssignmentTransition,
  isTerminalAssignment,
  isActiveAssignment,
  canCancelAssignment,
  calculateAcceptanceDeadline,
  hasAcceptanceTimedOut,
  transitionAssignment,
} from "../src/modules/assignments/assignment.lifecycle.js";

import type {
  Assignment,
} from "../src/modules/assignments/assignment.types.js";

const now =
  "2026-12-18T12:00:00.000Z";

const acceptanceDeadline =
  "2026-12-18T12:05:00.000Z";

const deliveryDeadline =
  "2026-12-18T13:00:00.000Z";

function createAssignment(
  overrides: Partial<Assignment> = {},
): Assignment {
  return {
    id: "A1",

    donationId: "D1",

    volunteerId: "V1",

    ngoId: "N1",

    quantity: 150,

    status: "ASSIGNED",

    acceptanceDeadline,

    version: 1,

    createdAt: now,

    updatedAt: now,

    decision: {
      matchingScore: 89.42,

      recommendationTier: "PREFERRED",

      riskLevel: "LOW",

      riskScore: 0,

      estimatedRoadDistanceKm: 5,

      estimatedDurationMinutes: 30,

      estimatedDeliveryAt:
        "2026-12-18T12:30:00.000Z",

      deadlineSlackMinutes: 30,

      evaluatedAt: now,
    },

    history: [
      {
        id: "E1",

        fromStatus: null,

        toStatus: "ASSIGNED",

        actor: "COORDINATOR",

        timestamp: now,

        reasonCode: null,
      },
    ],

    ...overrides,
  };
}

test("allows assignment acceptance", () => {
  assert.equal(
    canTransitionAssignment(
      "ASSIGNED",
      "ACCEPTED",
    ),
    true,
  );
});

test("allows assignment rejection", () => {
  assert.equal(
    canTransitionAssignment(
      "ASSIGNED",
      "REJECTED",
    ),
    true,
  );
});

test("allows cancellation before pickup", () => {
  assert.equal(
    canTransitionAssignment(
      "ACCEPTED",
      "CANCELLED",
    ),
    true,
  );
});

test("prevents cancellation after pickup", () => {
  assert.equal(
    canTransitionAssignment(
      "PICKED_UP",
      "CANCELLED",
    ),
    false,
  );
});

test("prevents skipping directly to delivery", () => {
  assert.equal(
    canTransitionAssignment(
      "ASSIGNED",
      "DELIVERED",
    ),
    false,
  );
});

test("allows transportation after pickup", () => {
  assert.equal(
    canTransitionAssignment(
      "PICKED_UP",
      "IN_TRANSIT",
    ),
    true,
  );
});

test("allows successful delivery", () => {
  assert.equal(
    canTransitionAssignment(
      "IN_TRANSIT",
      "DELIVERED",
    ),
    true,
  );
});

test("allows disruption during transportation", () => {
  assert.equal(
    canTransitionAssignment(
      "IN_TRANSIT",
      "EXCEPTION",
    ),
    true,
  );
});

test("allows recovery from exception", () => {
  assert.equal(
    canTransitionAssignment(
      "EXCEPTION",
      "IN_TRANSIT",
    ),
    true,
  );
});

test("prevents reopening completed assignment", () => {
  assert.throws(
    () =>
      validateAssignmentTransition(
        "DELIVERED",
        "ASSIGNED",
      ),
    /Invalid assignment transition/,
  );
});

test("recognizes delivered assignment as terminal", () => {
  assert.equal(
    isTerminalAssignment("DELIVERED"),
    true,
  );
});

test("recognizes cancelled assignment as terminal", () => {
  assert.equal(
    isTerminalAssignment("CANCELLED"),
    true,
  );
});

test("recognizes timed-out assignment as terminal", () => {
  assert.equal(
    isTerminalAssignment("TIMED_OUT"),
    true,
  );
});

test("recognizes accepted assignment as active", () => {
  assert.equal(
    isActiveAssignment("ACCEPTED"),
    true,
  );
});

test("exception remains active until resolved", () => {
  assert.equal(
    isActiveAssignment("EXCEPTION"),
    true,
  );
});

test("allows cancellation of assigned donation rescue", () => {
  assert.equal(
    canCancelAssignment("ASSIGNED"),
    true,
  );
});

test("prevents cancellation in transit", () => {
  assert.equal(
    canCancelAssignment("IN_TRANSIT"),
    false,
  );
});

test("calculates default acceptance deadline", () => {
  const result = calculateAcceptanceDeadline(
    now,
    deliveryDeadline,
  );

  assert.equal(result, acceptanceDeadline);
});

test("supports custom acceptance timeout", () => {
  const result = calculateAcceptanceDeadline(
    now,
    deliveryDeadline,
    10,
  );

  assert.equal(
    result,
    "2026-12-18T12:10:00.000Z",
  );
});

test("caps acceptance window at delivery deadline", () => {
  const result = calculateAcceptanceDeadline(
    now,
    "2026-12-18T12:03:00.000Z",
  );

  assert.equal(
    result,
    "2026-12-18T12:03:00.000Z",
  );
});

test("rejects expired donation deadline", () => {
  assert.throws(
    () =>
      calculateAcceptanceDeadline(
        now,
        "2026-12-18T11:00:00.000Z",
      ),
    /expired donation/,
  );
});

test("rejects invalid acceptance timeout", () => {
  assert.throws(
    () =>
      calculateAcceptanceDeadline(
        now,
        deliveryDeadline,
        0,
      ),
    RangeError,
  );
});

test("detects assignment timeout", () => {
  const assignment = createAssignment();

  assert.equal(
    hasAcceptanceTimedOut(
      assignment,
      "2026-12-18T12:06:00.000Z",
    ),
    true,
  );
});

test("detects timeout at exact deadline", () => {
  assert.equal(
    hasAcceptanceTimedOut(
      createAssignment(),
      acceptanceDeadline,
    ),
    true,
  );
});

test("does not timeout before acceptance deadline", () => {
  assert.equal(
    hasAcceptanceTimedOut(
      createAssignment(),
      "2026-12-18T12:04:59.000Z",
    ),
    false,
  );
});

test("accepted assignment cannot time out", () => {
  const assignment = createAssignment({
    status: "ACCEPTED",
  });

  assert.equal(
    hasAcceptanceTimedOut(
      assignment,
      "2026-12-18T12:30:00.000Z",
    ),
    false,
  );
});

test("successful transition increments version", () => {
  const result = transitionAssignment(
    createAssignment(),
    {
      nextStatus: "ACCEPTED",

      actor: "VOLUNTEER",

      currentTime:
        "2026-12-18T12:02:00.000Z",
    },
  );

  assert.equal(result.version, 2);

  assert.equal(result.status, "ACCEPTED");
});

test("successful transition appends history", () => {
  const result = transitionAssignment(
    createAssignment(),
    {
      nextStatus: "ACCEPTED",

      actor: "VOLUNTEER",

      currentTime:
        "2026-12-18T12:02:00.000Z",
    },
  );

  assert.equal(result.history.length, 2);

  const event = result.history[1];

  assert.ok(event);

  assert.equal(event.fromStatus, "ASSIGNED");

  assert.equal(event.toStatus, "ACCEPTED");

  assert.equal(event.actor, "VOLUNTEER");

  assert.ok(event.id);
});

test("transition preserves original assignment", () => {
  const original = createAssignment();

  const updated = transitionAssignment(
    original,
    {
      nextStatus: "ACCEPTED",

      actor: "VOLUNTEER",

      currentTime:
        "2026-12-18T12:02:00.000Z",
    },
  );

  assert.equal(original.status, "ASSIGNED");

  assert.equal(original.version, 1);

  assert.equal(original.history.length, 1);

  assert.equal(updated.status, "ACCEPTED");

  assert.notEqual(original, updated);
});

test("preserves original decision snapshot", () => {
  const original = createAssignment();

  const updated = transitionAssignment(
    original,
    {
      nextStatus: "ACCEPTED",

      actor: "VOLUNTEER",

      currentTime:
        "2026-12-18T12:02:00.000Z",
    },
  );

  assert.deepEqual(
    original.decision,
    updated.decision,
  );
});

test("rejects unauthorized acceptance actor", () => {
  assert.throws(
    () =>
      transitionAssignment(
        createAssignment(),
        {
          nextStatus: "ACCEPTED",

          actor: "COORDINATOR",

          currentTime:
            "2026-12-18T12:02:00.000Z",
        },
      ),
    /Actor cannot perform/,
  );
});

test("prevents acceptance after timeout", () => {
  assert.throws(
    () =>
      transitionAssignment(
        createAssignment(),
        {
          nextStatus: "ACCEPTED",

          actor: "VOLUNTEER",

          currentTime:
            "2026-12-18T12:06:00.000Z",
        },
      ),
    /acceptance deadline has passed/,
  );
});

test("prevents premature timeout", () => {
  assert.throws(
    () =>
      transitionAssignment(
        createAssignment(),
        {
          nextStatus: "TIMED_OUT",

          actor: "SYSTEM",

          currentTime:
            "2026-12-18T12:02:00.000Z",
        },
      ),
    /acceptance window is still open/,
  );
});

test("system can time out expired assignment", () => {
  const updated = transitionAssignment(
    createAssignment(),
    {
      nextStatus: "TIMED_OUT",

      actor: "SYSTEM",

      currentTime:
        "2026-12-18T12:06:00.000Z",
    },
  );

  assert.equal(updated.status, "TIMED_OUT");

  assert.equal(
    updated.history[1]?.reasonCode,
    "ACCEPTANCE_TIMEOUT",
  );
});

test("requires cancellation reason", () => {
  assert.throws(
    () =>
      transitionAssignment(
        createAssignment(),
        {
          nextStatus: "CANCELLED",

          actor: "VOLUNTEER",

          currentTime:
            "2026-12-18T12:02:00.000Z",
        },
      ),
    /reason code is required/,
  );
});

test("records cancellation reason", () => {
  const updated = transitionAssignment(
    createAssignment(),
    {
      nextStatus: "CANCELLED",

      actor: "VOLUNTEER",

      currentTime:
        "2026-12-18T12:02:00.000Z",

      reasonCode: "VEHICLE_BREAKDOWN",
    },
  );

  assert.equal(updated.status, "CANCELLED");

  assert.equal(
    updated.history[1]?.reasonCode,
    "VEHICLE_BREAKDOWN",
  );
});

test("prevents chronological inconsistencies", () => {
  assert.throws(
    () =>
      transitionAssignment(
        createAssignment(),
        {
          nextStatus: "ACCEPTED",

          actor: "VOLUNTEER",

          currentTime:
            "2026-12-18T11:59:00.000Z",
        },
      ),
    /cannot precede/,
  );
});

test("volunteer cannot independently resolve exception", () => {
  const assignment = createAssignment({
    status: "EXCEPTION",
  });

  assert.throws(
    () =>
      transitionAssignment(
        assignment,
        {
          nextStatus: "IN_TRANSIT",

          actor: "VOLUNTEER",

          currentTime:
            "2026-12-18T12:20:00.000Z",
        },
      ),
    /Only a coordinator/,
  );
});

test("supports complete successful rescue lifecycle", () => {
  let assignment = createAssignment();

  assignment = transitionAssignment(
    assignment,
    {
      nextStatus: "ACCEPTED",
      actor: "VOLUNTEER",
      currentTime:
        "2026-12-18T12:02:00.000Z",
    },
  );

  assignment = transitionAssignment(
    assignment,
    {
      nextStatus: "PICKED_UP",
      actor: "VOLUNTEER",
      currentTime:
        "2026-12-18T12:12:00.000Z",
    },
  );

  assignment = transitionAssignment(
    assignment,
    {
      nextStatus: "IN_TRANSIT",
      actor: "VOLUNTEER",
      currentTime:
        "2026-12-18T12:15:00.000Z",
    },
  );

  assignment = transitionAssignment(
    assignment,
    {
      nextStatus: "DELIVERED",
      actor: "VOLUNTEER",
      currentTime:
        "2026-12-18T12:30:00.000Z",
    },
  );

  assert.equal(assignment.status, "DELIVERED");

  assert.equal(assignment.version, 5);

  assert.equal(assignment.history.length, 5);

  assert.equal(
    isTerminalAssignment(assignment.status),
    true,
  );

  assert.deepEqual(
    assignment.history.map(
      (event) => event.toStatus,
    ),

    [
      "ASSIGNED",
      "ACCEPTED",
      "PICKED_UP",
      "IN_TRANSIT",
      "DELIVERED",
    ],
  );
});