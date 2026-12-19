import type {
    SimulationEnvironment,
} from "./simulation.environment.js";

import type {
    SimulationResponseResult,
} from "./simulation.response.js";

import type {
    RecoveryExecutionResult,
} from "../modules/recovery/recovery.execution.js";

import type {
    RecoveryEventSource,
} from "../modules/analytics/recovery-event.types.js";

import {
    shouldRecoverAfterCancellation,
} from "../modules/recovery/recovery.policy.js";


export function getSimulationRecoverySource(
    response: SimulationResponseResult,
): RecoveryEventSource | null {

    switch (response.outcome) {

        case "REJECTED":

            return "VOLUNTEER_REJECTION";


        case "TIMED_OUT":

            return "ACCEPTANCE_TIMEOUT";


        case "CANCELLED": {

            const reason =
                response.scheduledDisruption;

            if (
                reason === "VEHICLE_BREAKDOWN" ||
                reason === "NGO_UNAVAILABLE" ||
                reason === "TRAFFIC_DISRUPTION"
            ) {

                if (
                    shouldRecoverAfterCancellation(
                        reason,
                    )
                ) {
                    return "ASSIGNMENT_CANCELLATION";
                }
            }

            return null;
        }


        case "ACCEPTED":
        case "STALE_EVENT":

            return null;
    }
}


export async function executeSimulationRecovery(
    environment: SimulationEnvironment,

    response: SimulationResponseResult,
): Promise<RecoveryExecutionResult | null> {

    const source =
        getSimulationRecoverySource(
            response,
        );


    if (source === null) {
        return null;
    }


    return environment.recoveryService
        .recoverAssignment(
            response.assignmentId,

            source,
        );
}