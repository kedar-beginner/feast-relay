import type {
    Assignment,
} from "../modules/assignments/assignment.types.js";

import {
    releaseAssignmentInDraft,
} from "../modules/assignments/assignment.actions.js";

import {
    hasAcceptanceTimedOut,
} from "../modules/assignments/assignment.lifecycle.js";

import type {
    SimulationEnvironment,
} from "./simulation.environment.js";

import {
    getSimulationAttempt,
} from "./simulation.disruptions.js";

import type {
    SimulationDisruption,
} from "./simulation.disruptions.js";


export type SimulationResponseOutcome =
    | "ACCEPTED"
    | "REJECTED"
    | "TIMED_OUT"
    | "CANCELLED"
    | "STALE_EVENT";


export interface SimulationResponseResult {

    readonly assignmentId: string;

    readonly donationId: string;

    readonly attemptNumber: number;

    readonly scheduledDisruption:
        SimulationDisruption;

    readonly outcome:
        SimulationResponseOutcome;

    readonly assignment:
        Assignment;

    readonly processedAt: string;
}


export type SimulationResponseHandler = (
    result: SimulationResponseResult,
) => void | Promise<void>;


export function scheduleVolunteerResponse(
    environment: SimulationEnvironment,

    assignment: Assignment,

    attemptNumber: number,

    onResponse: SimulationResponseHandler,
): void {

    const {
        workload,
        scheduler,
        clock,
    } = environment;


    const attempt = getSimulationAttempt(
        workload.disruptionSchedules,

        assignment.donationId,

        attemptNumber,
    );


    const createdAt =
        Date.parse(assignment.createdAt);

    const acceptanceDeadline =
        Date.parse(assignment.acceptanceDeadline);


    if (
        !Number.isFinite(createdAt) ||
        !Number.isFinite(acceptanceDeadline) ||
        acceptanceDeadline < createdAt
    ) {
        throw new Error(
            "Invalid simulation assignment timestamps",
        );
    }


    const responseTime =
        createdAt +
        attempt.responseDelaySeconds * 1000;


    const shouldTimeout =
        attempt.disruption === "ACCEPTANCE_TIMEOUT" ||
        responseTime >= acceptanceDeadline;


    const executionTime =
        shouldTimeout
            ? acceptanceDeadline
            : responseTime;


    const eventType =
        shouldTimeout
            ? "ACCEPTANCE_TIMEOUT"
            : attempt.disruption === "NONE"
                ? "VOLUNTEER_ACCEPTED"
                : "VOLUNTEER_DISRUPTION";


    scheduler.scheduleAt(

        executionTime,

        eventType,

        async () => {

            const current =
                environment.database.tables
                    .assignments.get(assignment.id);

            if (!current) {
                throw new Error(
                    `Simulation assignment missing: ${assignment.id}`,
                );
            }


            // Ignore events that are no longer applicable.

            if (
                current.status !== "ASSIGNED" ||
                current.version !== assignment.version
            ) {

                await onResponse({

                    assignmentId: assignment.id,

                    donationId: assignment.donationId,

                    attemptNumber,

                    scheduledDisruption:
                        attempt.disruption,

                    outcome: "STALE_EVENT",

                    assignment:
                        structuredClone(current),

                    processedAt: clock.nowISO(),
                });

                return;
            }


            let updatedAssignment: Assignment;

            let outcome: SimulationResponseOutcome;


            if (shouldTimeout) {

                updatedAssignment =
                    processSimulationTimeout(
                        environment,

                        current,
                    );

                outcome = "TIMED_OUT";

            } else {

                switch (attempt.disruption) {

                    case "NONE": {

                        updatedAssignment =
                            await environment
                                .assignmentService
                                .acceptAssignment(
                                    current.id,

                                    {
                                        expectedVersion:
                                            current.version,
                                    },
                                );

                        outcome = "ACCEPTED";

                        break;
                    }


                    case "VOLUNTEER_DECLINED": {

                        updatedAssignment =
                            await environment
                                .assignmentService
                                .rejectAssignment(
                                    current.id,

                                    {
                                        expectedVersion:
                                            current.version,

                                        reasonCode:
                                            "VOLUNTEER_DECLINED",
                                    },
                                );

                        outcome = "REJECTED";

                        break;
                    }


                    case "VEHICLE_BREAKDOWN":
                    case "NGO_UNAVAILABLE":
                    case "TRAFFIC_DISRUPTION": {

                        updatedAssignment =
                            await environment
                                .assignmentService
                                .cancelAssignment(
                                    current.id,

                                    {
                                        expectedVersion:
                                            current.version,

                                        reasonCode:
                                            attempt.disruption,
                                    },
                                );

                        outcome = "CANCELLED";

                        break;
                    }


                    default: {

                        throw new Error(
                            "Unsupported simulation disruption",
                        );
                    }
                }
            }


            await onResponse({

                assignmentId: assignment.id,

                donationId: assignment.donationId,

                attemptNumber,

                scheduledDisruption:
                    attempt.disruption,

                outcome,

                assignment: updatedAssignment,

                processedAt: clock.nowISO(),
            });
        },
    );
}


function processSimulationTimeout(
    environment: SimulationEnvironment,

    assignment: Assignment,
): Assignment {

    const currentTime =
        environment.clock.nowISO();


    return environment.database.transaction(
        (draft) => {

            const current =
                draft.assignments.get(
                    assignment.id,
                );

            if (!current) {
                throw new Error(
                    "Timeout assignment not found",
                );
            }

            if (
                !hasAcceptanceTimedOut(
                    current,

                    currentTime,
                )
            ) {
                throw new Error(
                    "Assignment has not reached acceptance timeout",
                );
            }

            return releaseAssignmentInDraft(
                draft,

                current.id,

                assignment.version,

                {
                    nextStatus: "TIMED_OUT",

                    actor: "SYSTEM",

                    currentTime,

                    reasonCode: "ACCEPTANCE_TIMEOUT",
                },
            );
        },
    );
}