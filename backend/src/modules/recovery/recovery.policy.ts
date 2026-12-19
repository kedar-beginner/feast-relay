import type {
    CancelAssignmentInput,
} from "../assignments/assignment.schema.js";


export type CancellationReason =
    CancelAssignmentInput["reasonCode"];


export const cancellationRecoveryPolicy:
    Readonly<Record<CancellationReason, boolean>> = {
        VOLUNTEER_UNAVAILABLE: true,

        VEHICLE_BREAKDOWN: true,

        TRAFFIC_DISRUPTION: true,

        NGO_UNAVAILABLE: true,

        COORDINATOR_CANCELLED: false,

        DEADLINE_EXCEEDED: false,

        OTHER: false,
    };


export function shouldRecoverAfterCancellation(
    reason: CancellationReason,
): boolean {

    return cancellationRecoveryPolicy[reason] === true;
}