import type {
  Assignment,
  AssignmentReasonCode,
} from "../assignments/assignment.types.js";

import type {
  Donation,
} from "../donations/donation.types.js";

import type {
  TravelTimeConfig,
  DeliveryRiskConfig,
} from "../geospatial/geospatial.types.js";

export const RECOVERY_DECISIONS = [
  "SEARCH_REPLACEMENT",
  "AWAIT_RESPONSE",
  "MANUAL_INTERVENTION",
  "DEADLINE_EXPIRED",
  "RETRY_LIMIT_REACHED",
  "NO_ACTION",
] as const;

export type RecoveryDecision =
  (typeof RECOVERY_DECISIONS)[number];

export const RECOVERY_REASONS = [
  "VOLUNTEER_REJECTED",
  "ASSIGNMENT_CANCELLED",
  "ACCEPTANCE_TIMED_OUT",
  "ACCEPTANCE_TIMEOUT_PENDING",
  "POST_PICKUP_EXCEPTION",
  "INSUFFICIENT_TIME",
  "INSUFFICIENT_BUFFER",
  "DELIVERY_DEADLINE_PASSED",
  "MAXIMUM_ATTEMPTS_REACHED",
  "ASSIGNMENT_STILL_ACTIVE",
  "DELIVERY_ALREADY_COMPLETED",
  "DONATION_UNAVAILABLE",
  "DONOR_WITHDRAWAL",
  "FAILED_AFTER_PICKUP",
] as const;

export type RecoveryReason =
  (typeof RECOVERY_REASONS)[number];

export interface RecoveryConfig {
  readonly maxAutomaticRecoveryAttempts: number;

  readonly travelTime: TravelTimeConfig;

  readonly deliveryRisk: DeliveryRiskConfig;
}

export interface RecoveryDecisionInput {
  readonly donation: Pick<
    Donation,
    | "id"
    | "status"
    | "pickupAvailableAt"
    | "deliveryDeadline"
  >;

  readonly assignment: Pick<
    Assignment,
    | "id"
    | "donationId"
    | "volunteerId"
    | "ngoId"
    | "status"
    | "history"
    | "acceptanceDeadline"
  >;

  readonly recoveryAttempts: number;

  readonly currentTime: string;
}

export interface RecoveryDecisionResult {
  readonly donationId: string;

  readonly assignmentId: string;

  readonly decision: RecoveryDecision;

  readonly reason: RecoveryReason;

  readonly failureReason:
    AssignmentReasonCode | null;

  readonly shouldSearchReplacement: boolean;

  readonly requiresManualIntervention: boolean;

  readonly remainingMinutes: number;

  readonly minimumRescueMinutes: number;

  readonly minimumPreferredMinutes: number;

  readonly recoveryAttempts: number;

  readonly remainingAttempts: number;

  readonly evaluatedAt: string;
}