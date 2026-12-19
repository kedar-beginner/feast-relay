import type {
    Assignment,
} from "../assignments/assignment.types.js";

export interface RecoveryExclusions {
    excludedVolunteerIds: ReadonlySet<string>;

    excludedNgoIds: ReadonlySet<string>;

    recoveryAttempts: number;
}

export function buildRecoveryExclusions(
    donationId: string,
    assignments: readonly Assignment[],
): RecoveryExclusions {

    const excludedVolunteerIds = new Set<string>();

    const excludedNgoIds = new Set<string>();

    let recoveryAttempts = 0;

    for (const assignment of assignments) {

        if (assignment.donationId !== donationId) {
            continue;
        }

        if (assignment.recoveryOfAssignmentId !== undefined) {
            recoveryAttempts++;
        }

        if (
            assignment.status !== "REJECTED" &&
            assignment.status !== "CANCELLED" &&
            assignment.status !== "TIMED_OUT"
        ) {
            continue;
        }

        const lastEvent = assignment.history.at(-1);

        const reason = lastEvent?.reasonCode;

        if (reason === "NGO_UNAVAILABLE") {

            excludedNgoIds.add(assignment.ngoId);

            continue;
        }

        if (reason === "DONOR_CANCELLED") {
            continue;
        }

        excludedVolunteerIds.add(
            assignment.volunteerId,
        );
    }

    return {
        excludedVolunteerIds,
        excludedNgoIds,
        recoveryAttempts,
    };
}