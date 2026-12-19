import type {
    Assignment,
    AssignmentEvent,
    AssignmentReasonCode,
} from "../assignments/assignment.types.js";


export type AnalyticsAssignment =
    Pick<
        Assignment,
        | "id"
        | "donationId"
        | "quantity"
        | "status"
        | "createdAt"
        | "recoveryOfAssignmentId"
    > & {
        readonly history: readonly Pick<
            AssignmentEvent,
            "toStatus" | "timestamp" | "reasonCode"
        >[];
    };


export interface RecoveryAnalytics {

    readonly totalAssignments: number;

    readonly uniqueDonations: number;

    readonly originalAssignments: number;

    readonly recoveryAssignments: number;

    readonly disruptionCount: number;

    readonly disruptedDonations: number;

    readonly reassignedDonations: number;

    readonly recoveredDeliveredDonations: number;

    readonly mealsDeliveredAfterRecovery: number;

    readonly reassignmentRatePercent: number | null;

    readonly recoveryDeliveryRatePercent: number | null;

    readonly averageRecoveryTimeMs: number | null;

    readonly fastestRecoveryTimeMs: number | null;

    readonly slowestRecoveryTimeMs: number | null;

    readonly measuredRecoveryCount: number;

    readonly disruptionsByReason: Readonly<
        Partial<Record<AssignmentReasonCode, number>>
    >;
}