import type {
    AssignmentReasonCode,
    AssignmentStatus,
} from "../assignments/assignment.types.js";

import type {
    AnalyticsAssignment,
    RecoveryAnalytics,
} from "./recovery-analytics.types.js";


const disruptionStatuses =
    new Set<AssignmentStatus>([
        "REJECTED",
        "CANCELLED",
        "TIMED_OUT",
    ]);


function percentage(
    numerator: number,

    denominator: number,
): number | null {

    if (denominator === 0) {
        return null;
    }

    return Number(
        (
            numerator / denominator * 100
        ).toFixed(2),
    );
}


export function calculateRecoveryAnalytics(
    assignments: readonly AnalyticsAssignment[],
): RecoveryAnalytics {

    const assignmentsById =
        new Map<string, AnalyticsAssignment>();

    const donationIds = new Set<string>();

    const disruptedDonationIds = new Set<string>();

    const reassignedDonationIds = new Set<string>();

    const recoveredDeliveredDonationIds =
        new Set<string>();

    const disruptionsByReason:
        Partial<Record<AssignmentReasonCode, number>> =
        {};

    let recoveryAssignments = 0;

    let disruptionCount = 0;

    let mealsDeliveredAfterRecovery = 0;

    let totalRecoveryTimeMs = 0;

    let measuredRecoveryCount = 0;

    let fastestRecoveryTimeMs = Infinity;

    let slowestRecoveryTimeMs = -Infinity;


    // Pass 1: Index assignments and measure disruptions.

    for (const assignment of assignments) {

        if (assignmentsById.has(assignment.id)) {
            throw new Error(
                `Duplicate assignment ID: ${assignment.id}`,
            );
        }

        assignmentsById.set(
            assignment.id,
            assignment,
        );

        donationIds.add(
            assignment.donationId,
        );

        if (
            !disruptionStatuses.has(
                assignment.status,
            )
        ) {
            continue;
        }

        disruptionCount++;

        disruptedDonationIds.add(
            assignment.donationId,
        );

        const lastEvent = assignment.history.at(-1);

        const reason = lastEvent?.reasonCode;

        if (
            reason !== null &&
            reason !== undefined
        ) {

            disruptionsByReason[reason] =
                (disruptionsByReason[reason] ?? 0) + 1;
        }
    }


    // Pass 2: Measure recovery and delivery outcomes.

    for (const assignment of assignments) {

        const originalId =
            assignment.recoveryOfAssignmentId;

        if (originalId === undefined) {
            continue;
        }

        const original =
            assignmentsById.get(originalId);

        if (!original) {
            throw new Error(
                `Missing recovery source: ${originalId}`,
            );
        }

        if (original.id === assignment.id) {
            throw new Error(
                "Assignment cannot recover itself",
            );
        }

        if (
            original.donationId !==
            assignment.donationId
        ) {
            throw new Error(
                "Recovery donation mismatch",
            );
        }

        if (
            !disruptionStatuses.has(original.status)
        ) {
            throw new Error(
                "Recovery source is not disrupted",
            );
        }

        recoveryAssignments++;

        reassignedDonationIds.add(
            assignment.donationId,
        );


        // Count delivered quantities once per donation.

        if (
            assignment.status === "DELIVERED" &&
            !recoveredDeliveredDonationIds.has(
                assignment.donationId,
            )
        ) {

            recoveredDeliveredDonationIds.add(
                assignment.donationId,
            );

            mealsDeliveredAfterRecovery +=
                assignment.quantity;
        }


        // Calculate elapsed recovery time.

        const failureEvent =
            original.history.at(-1);

        if (
            !failureEvent ||
            failureEvent.toStatus !== original.status
        ) {
            continue;
        }

        const failedAt = Date.parse(
            failureEvent.timestamp,
        );

        const recoveredAt = Date.parse(
            assignment.createdAt,
        );

        if (
            !Number.isFinite(failedAt) ||
            !Number.isFinite(recoveredAt)
        ) {
            continue;
        }

        const recoveryTimeMs =
            recoveredAt - failedAt;

        if (recoveryTimeMs < 0) {
            continue;
        }

        totalRecoveryTimeMs += recoveryTimeMs;

        measuredRecoveryCount++;

        fastestRecoveryTimeMs = Math.min(
            fastestRecoveryTimeMs,
            recoveryTimeMs,
        );

        slowestRecoveryTimeMs = Math.max(
            slowestRecoveryTimeMs,
            recoveryTimeMs,
        );
    }


    return {

        totalAssignments:
            assignments.length,

        uniqueDonations:
            donationIds.size,

        originalAssignments:
            assignments.length - recoveryAssignments,

        recoveryAssignments,

        disruptionCount,

        disruptedDonations:
            disruptedDonationIds.size,

        reassignedDonations:
            reassignedDonationIds.size,

        recoveredDeliveredDonations:
            recoveredDeliveredDonationIds.size,

        mealsDeliveredAfterRecovery,

        reassignmentRatePercent: percentage(
            reassignedDonationIds.size,
            disruptedDonationIds.size,
        ),

        recoveryDeliveryRatePercent: percentage(
            recoveredDeliveredDonationIds.size,
            disruptedDonationIds.size,
        ),

        averageRecoveryTimeMs:
            measuredRecoveryCount === 0
                ? null
                : Number(
                    (
                        totalRecoveryTimeMs /
                        measuredRecoveryCount
                    ).toFixed(2),
                ),

        fastestRecoveryTimeMs:
            measuredRecoveryCount === 0
                ? null
                : fastestRecoveryTimeMs,

        slowestRecoveryTimeMs:
            measuredRecoveryCount === 0
                ? null
                : slowestRecoveryTimeMs,

        measuredRecoveryCount,

        disruptionsByReason,
    };
}