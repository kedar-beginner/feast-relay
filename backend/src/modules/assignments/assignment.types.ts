import type {
    DeliveryRiskLevel,
} from "../geospatial/geospatial.types.js";

import type {
    RecommendationTier,
} from "../matching/matching.types.js";

export const ASSIGNMENT_STATUSES = [
    "ASSIGNED",
    "ACCEPTED",
    "PICKED_UP",
    "IN_TRANSIT",
    "DELIVERED",
    "REJECTED",
    "CANCELLED",
    "TIMED_OUT",
    "EXCEPTION",
    "FAILED",
] as const;

export type AssignmentStatus =
    (typeof ASSIGNMENT_STATUSES)[number];

export const ASSIGNMENT_ACTORS = [
    "SYSTEM",
    "COORDINATOR",
    "VOLUNTEER",
] as const;

export type AssignmentActor =
    (typeof ASSIGNMENT_ACTORS)[number];

export const ASSIGNMENT_REASON_CODES = [
    "VOLUNTEER_DECLINED",
    "VOLUNTEER_UNAVAILABLE",
    "VEHICLE_BREAKDOWN",
    "TRAFFIC_DISRUPTION",
    "DONOR_CANCELLED",
    "NGO_UNAVAILABLE",
    "ACCEPTANCE_TIMEOUT",
    "DEADLINE_EXCEEDED",
    "COORDINATOR_CANCELLED",
    "OTHER",
] as const;

export type AssignmentReasonCode =
    (typeof ASSIGNMENT_REASON_CODES)[number];

export interface AssignmentEvent {
    readonly id: string;

    readonly fromStatus: AssignmentStatus | null;

    readonly toStatus: AssignmentStatus;

    readonly actor: AssignmentActor;

    readonly timestamp: string;

    readonly reasonCode:
    AssignmentReasonCode | null;
}

export interface AssignmentDecisionSnapshot {
    readonly matchingScore: number;

    readonly recommendationTier: RecommendationTier;

    readonly riskLevel: DeliveryRiskLevel;

    readonly riskScore: number;

    readonly estimatedRoadDistanceKm: number;

    readonly estimatedDurationMinutes: number;

    readonly estimatedDeliveryAt: string;

    readonly deadlineSlackMinutes: number;

    readonly evaluatedAt: string;
}

export interface Assignment {
    readonly id: string;

    readonly recoveryOfAssignmentId?: string;

    readonly donationId: string;

    readonly volunteerId: string;

    readonly ngoId: string;

    readonly quantity: number;

    readonly status: AssignmentStatus;

    readonly acceptanceDeadline: string;

    readonly decision: AssignmentDecisionSnapshot;

    readonly history: readonly AssignmentEvent[];

    readonly performance?: DeliveryPerformance;

    readonly version: number;

    readonly createdAt: string;

    readonly updatedAt: string;
}

export interface AssignmentTransitionInput {
    readonly nextStatus: AssignmentStatus;

    readonly actor: AssignmentActor;

    readonly currentTime: string;

    readonly reasonCode?: AssignmentReasonCode;
}

export interface AssignmentIdempotencyRecord {
    readonly key: string;

    readonly requestFingerprint: string;

    readonly assignmentId: string;

    readonly response: Assignment;

    readonly createdAt: string;
}

export interface AssignmentTimeoutResult {
  readonly evaluatedAt: string;

  readonly processedCount: number;

  readonly timedOutAssignmentIds:
    readonly string[];
}

export interface DeliveryPerformance {
  readonly predictedDurationMinutes: number;

  readonly actualDurationMinutes: number;

  readonly predictionErrorMinutes: number;

  readonly absoluteErrorMinutes: number;

  readonly actualSlackMinutes: number;

  readonly lateByMinutes: number;

  readonly deliveredOnTime: boolean;

  readonly deliveredAt: string;
}

export type FulfillmentAction =
  | "PICKUP"
  | "START_TRANSIT"
  | "DELIVER"
  | "REPORT_EXCEPTION"
  | "RESUME_TRANSIT";