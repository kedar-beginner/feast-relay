import { randomUUID } from "node:crypto";

import { AppError } from "../../errors/AppError.js";

import {
  parseTimestamp,
  MILLISECONDS_PER_MINUTE,
} from "../../utils/time.js";

import {
  DEFAULT_ACCEPTANCE_TIMEOUT_MINUTES,
} from "./assignment.config.js";

import type {
  Assignment,
  AssignmentActor,
  AssignmentEvent,
  AssignmentStatus,
  AssignmentTransitionInput,
} from "./assignment.types.js";

export const ASSIGNMENT_TRANSITIONS:
  Readonly<
    Record<
      AssignmentStatus,
      readonly AssignmentStatus[]
    >
  > = {
    ASSIGNED: [
      "ACCEPTED",
      "REJECTED",
      "CANCELLED",
      "TIMED_OUT",
    ],

    ACCEPTED: [
      "PICKED_UP",
      "CANCELLED",
    ],

    PICKED_UP: [
      "IN_TRANSIT",
      "EXCEPTION",
    ],

    IN_TRANSIT: [
      "DELIVERED",
      "EXCEPTION",
    ],

    EXCEPTION: [
      "IN_TRANSIT",
      "FAILED",
    ],

    DELIVERED: [],

    REJECTED: [],

    CANCELLED: [],

    TIMED_OUT: [],

    FAILED: [],
  };

  const TRANSITION_ACTORS:
  Readonly<
    Record<
      AssignmentStatus,
      readonly AssignmentActor[]
    >
  > = {
    ASSIGNED: [
      "SYSTEM",
      "COORDINATOR",
    ],

    ACCEPTED: [
      "VOLUNTEER",
    ],

    REJECTED: [
      "VOLUNTEER",
    ],

    CANCELLED: [
      "VOLUNTEER",
      "COORDINATOR",
      "SYSTEM",
    ],

    TIMED_OUT: [
      "SYSTEM",
    ],

    PICKED_UP: [
      "VOLUNTEER",
    ],

    IN_TRANSIT: [
      "VOLUNTEER",
      "COORDINATOR",
    ],

    DELIVERED: [
      "VOLUNTEER",
      "COORDINATOR",
    ],

    EXCEPTION: [
      "VOLUNTEER",
      "COORDINATOR",
      "SYSTEM",
    ],

    FAILED: [
      "COORDINATOR",
    ],
  };

  export function canTransitionAssignment(
  currentStatus: AssignmentStatus,

  nextStatus: AssignmentStatus,
): boolean {
  return ASSIGNMENT_TRANSITIONS[
    currentStatus
  ].includes(nextStatus);
}

export function validateAssignmentTransition(
  currentStatus: AssignmentStatus,

  nextStatus: AssignmentStatus,
): void {
  if (
    !canTransitionAssignment(
      currentStatus,
      nextStatus,
    )
  ) {
    throw new AppError(
      `Invalid assignment transition from ${currentStatus} to ${nextStatus}`,
      409,
    );
  }
}

export function isTerminalAssignment(
  status: AssignmentStatus,
): boolean {
  return (
    ASSIGNMENT_TRANSITIONS[status].length === 0
  );
}

export function isActiveAssignment(
  status: AssignmentStatus,
): boolean {
  return !isTerminalAssignment(status);
}

export function canCancelAssignment(
  status: AssignmentStatus,
): boolean {
  return canTransitionAssignment(
    status,
    "CANCELLED",
  );
}

export function calculateAcceptanceDeadline(
  currentTime: string,

  deliveryDeadline: string,

  timeoutMinutes: number =
    DEFAULT_ACCEPTANCE_TIMEOUT_MINUTES,
): string {
  if (
    !Number.isFinite(timeoutMinutes) ||
    timeoutMinutes <= 0
  ) {
    throw new RangeError(
      "Acceptance timeout must be positive",
    );
  }

  const currentMs = parseTimestamp(currentTime);

  const deliveryDeadlineMs =
    parseTimestamp(deliveryDeadline);

  if (deliveryDeadlineMs <= currentMs) {
    throw new AppError(
      "Cannot assign an expired donation",
      409,
    );
  }

  const timeoutMs =
    currentMs +
    Math.ceil(
      timeoutMinutes *
        MILLISECONDS_PER_MINUTE,
    );

  const acceptanceDeadlineMs = Math.min(
    timeoutMs,

    deliveryDeadlineMs,
  );

  return new Date(
    acceptanceDeadlineMs,
  ).toISOString();
}

export function hasAcceptanceTimedOut(
  assignment: Pick<
    Assignment,
    "status" | "acceptanceDeadline"
  >,

  currentTime: string,
): boolean {
  if (assignment.status !== "ASSIGNED") {
    return false;
  }

  return (
    parseTimestamp(currentTime) >=
    parseTimestamp(
      assignment.acceptanceDeadline,
    )
  );
}

export function transitionAssignment(
  assignment: Assignment,

  input: AssignmentTransitionInput,
): Assignment {
  const {
    nextStatus,

    actor,

    currentTime,

    reasonCode,
  } = input;

  validateAssignmentTransition(
    assignment.status,

    nextStatus,
  );

  if (
    !TRANSITION_ACTORS[nextStatus]
      .includes(actor)
  ) {
    throw new AppError(
      "Actor cannot perform this assignment transition",
      403,
    );
  }

  if (
    assignment.status === "EXCEPTION" &&
    actor !== "COORDINATOR"
  ) {
    throw new AppError(
      "Only a coordinator can resolve an assignment exception",
      403,
    );
  }

  const currentMs = parseTimestamp(
    currentTime,
  );

  const previousMs = parseTimestamp(
    assignment.updatedAt,
  );

  if (currentMs < previousMs) {
    throw new AppError(
      "Transition cannot precede the previous assignment update",
      409,
    );
  }

  const timedOut = hasAcceptanceTimedOut(
    assignment,

    currentTime,
  );

  if (
    nextStatus === "TIMED_OUT" &&
    !timedOut
  ) {
    throw new AppError(
      "Assignment acceptance window is still open",
      409,
    );
  }

  if (
    timedOut &&
    nextStatus !== "TIMED_OUT"
  ) {
    throw new AppError(
      "Assignment acceptance deadline has passed",
      409,
    );
  }

  const reasonRequired =
    nextStatus === "REJECTED" ||
    nextStatus === "CANCELLED" ||
    nextStatus === "EXCEPTION" ||
    nextStatus === "FAILED";

  if (reasonRequired && !reasonCode) {
    throw new AppError(
      "A reason code is required for this transition",
      400,
    );
  }

  if (
    !reasonRequired &&
    nextStatus !== "TIMED_OUT" &&
    reasonCode !== undefined
  ) {
    throw new AppError(
      "This transition does not accept a reason code",
      400,
    );
  }

  const event: AssignmentEvent = {
    id: randomUUID(),

    fromStatus: assignment.status,

    toStatus: nextStatus,

    actor,

    timestamp: currentTime,

    reasonCode:
      nextStatus === "TIMED_OUT"
        ? "ACCEPTANCE_TIMEOUT"
        : reasonCode ?? null,
  };

  return {
    ...assignment,

    status: nextStatus,

    version: assignment.version + 1,

    updatedAt: currentTime,

    history: [
      ...assignment.history,
      event,
    ],
  };
}