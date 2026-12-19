import {
    createSimulationEnvironment,
} from "./simulation.environment.js";

import {
    scheduleDonationArrivals,
} from "./simulation.dispatch.js";

import {
    scheduleVolunteerResponse,
} from "./simulation.response.js";

import {
    scheduleSimulationDelivery,
} from "./simulation.delivery.js";

import {
    summarizeSimulationWorkload,
} from "./simulation.workload.js";

import type {
    SimulationWorkload,
} from "./simulation.workload.js";

import type {
    SimulationResult,
} from "./simulation.result.js";

import {
    executeSimulationRecovery,
} from "./simulation.recovery.js";

import type {
    SimulationMode,
} from "./simulation.result.js";

import type {
    Assignment,
} from "../modules/assignments/assignment.types.js";


function round(
    value: number,

    digits: number = 2,
): number {

    return Number(value.toFixed(digits));
}


function percentage(
    numerator: number,

    denominator: number,
): number {

    if (denominator === 0) {
        return 0;
    }

    return round(
        numerator / denominator * 100,
    );
}


export async function runSimulation(
    workload: SimulationWorkload,

    mode: SimulationMode,
): Promise<SimulationResult> {

    const startedAt = performance.now();


    const environment =
        createSimulationEnvironment(workload);


    const workloadSummary =
        summarizeSimulationWorkload(workload);


    const dispatch = {

        assigned: 0,

        unmatched: 0,

        fallbackOnly: 0,
    };


    const responses = {

        accepted: 0,

        rejected: 0,

        cancelled: 0,

        timedOut: 0,

        staleEvents: 0,
    };


    let expiredBeforePickup = 0;


    const recovery = {

        attempted: 0,

        successful: 0,

        noReplacement: 0,

        fallbackOnly: 0,

        skipped: 0,

        staleAssignments: 0,

        alreadyRecovered: 0,

        manualInterventions: 0,

        recoveredDeliveredDonations: 0,

        recoveredDeliveredMeals: 0,

        recoveredOnTimeMeals: 0,
    };


    function scheduleAssignmentAttempt(
        assignment: Assignment,

        attemptNumber: number,
    ): void {

        scheduleVolunteerResponse(
            environment,

            assignment,

            attemptNumber,

            async (response) => {

                switch (response.outcome) {

                    case "ACCEPTED": {

                        responses.accepted++;

                        scheduleSimulationDelivery(
                            environment,

                            response.assignment,

                            (delivery) => {

                                if (
                                    delivery.outcome ===
                                    "EXPIRED_BEFORE_PICKUP"
                                ) {
                                    expiredBeforePickup++;
                                }

                                if (
                                    delivery.outcome ===
                                    "STALE_EVENT"
                                ) {
                                    responses.staleEvents++;
                                }
                            },
                        );

                        return;
                    }


                    case "REJECTED":

                        responses.rejected++;

                        break;


                    case "CANCELLED":

                        responses.cancelled++;

                        break;


                    case "TIMED_OUT":

                        responses.timedOut++;

                        break;


                    case "STALE_EVENT":

                        responses.staleEvents++;

                        return;
                }


                if (mode === "BASELINE") {
                    return;
                }


                const result =
                    await executeSimulationRecovery(
                        environment,

                        response,
                    );


                if (!result) {
                    return;
                }


                if (
                    result.outcome ===
                    "ALREADY_RECOVERED"
                ) {

                    recovery.alreadyRecovered++;

                    return;
                }


                recovery.attempted++;


                if (
                    result.requiresManualIntervention
                ) {
                    recovery.manualInterventions++;
                }


                switch (result.outcome) {

                    case "RECOVERED": {

                        recovery.successful++;


                        scheduleAssignmentAttempt(
                            result.replacement,

                            attemptNumber + 1,
                        );

                        break;
                    }


                    case "NO_REPLACEMENT_FOUND":

                        recovery.noReplacement++;

                        break;


                    case "FALLBACK_ONLY":

                        recovery.fallbackOnly++;

                        break;


                    case "SEARCH_SKIPPED":

                        recovery.skipped++;

                        break;


                    case "STALE_ASSIGNMENT":

                        recovery.staleAssignments++;

                        break;
                }
            },
        );
    }


    scheduleDonationArrivals(
        environment,

        (dispatchResult) => {

            if (dispatchResult.outcome === "NO_MATCH") {

                dispatch.unmatched++;

                return;
            }


            if (
                dispatchResult.outcome ===
                "FALLBACK_ONLY"
            ) {

                dispatch.fallbackOnly++;

                return;
            }


            if (dispatchResult.outcome !== "ASSIGNED") {
                return;
            }


            dispatch.assigned++;


            scheduleAssignmentAttempt(
                dispatchResult.assignment,

                1,
            );
        },
    );

    const execution =
        await environment.scheduler.run();


    const state =
        environment.database.snapshot();


    let delivered = 0;

    let onTimeDeliveries = 0;

    let lateDeliveries = 0;

    let deliveredMeals = 0;

    let onTimeMeals = 0;

    let totalDeliveryMinutes = 0;

    let totalAbsoluteErrorMinutes = 0;


    const deliveredDonationIds =
        new Set<string>();


    for (const assignment of state.assignments.values()) {

        if (assignment.status !== "DELIVERED") {
            continue;
        }


        if (
            deliveredDonationIds.has(
                assignment.donationId,
            )
        ) {
            throw new Error(
                "Duplicate delivered donation detected",
            );
        }


        deliveredDonationIds.add(
            assignment.donationId,
        );


        const deliveryPerformance =
            assignment.performance;


        if (!deliveryPerformance) {
            throw new Error(
                "Delivered assignment has no performance metrics",
            );
        }


        delivered++;

        deliveredMeals += assignment.quantity;

        if (
            assignment.recoveryOfAssignmentId !==
            undefined
        ) {

            recovery.recoveredDeliveredDonations++;

            recovery.recoveredDeliveredMeals +=
                assignment.quantity;

            if (
                deliveryPerformance.deliveredOnTime
            ) {

                recovery.recoveredOnTimeMeals +=
                    assignment.quantity;
            }
        }


        totalDeliveryMinutes +=
            deliveryPerformance.actualDurationMinutes;


        totalAbsoluteErrorMinutes +=
            deliveryPerformance.absoluteErrorMinutes;


        if (deliveryPerformance.deliveredOnTime) {

            onTimeDeliveries++;

            onTimeMeals += assignment.quantity;

        } else {

            lateDeliveries++;
        }
    }


    let availableVolunteers = 0;

    let offlineVolunteers = 0;

    let occupiedVolunteers = 0;


    for (const volunteer of state.volunteers.values()) {

        switch (volunteer.status) {

            case "AVAILABLE":

                availableVolunteers++;

                break;


            case "OFFLINE":

                offlineVolunteers++;

                break;


            case "ASSIGNED":
            case "ON_DELIVERY":

                occupiedVolunteers++;

                break;
        }
    }


    let reservedNgoCapacity = 0;

    let receivedNgoQuantity = 0;


    for (const ngo of state.ngos.values()) {

        if (
            ngo.reservedCapacity < 0 ||
            ngo.receivedQuantity < 0 ||
            ngo.reservedCapacity +
            ngo.receivedQuantity >
            ngo.totalCapacity
        ) {

            throw new Error(
                `Invalid NGO capacity: ${ngo.id}`,
            );
        }


        reservedNgoCapacity +=
            ngo.reservedCapacity;

        receivedNgoQuantity +=
            ngo.receivedQuantity;
    }


    // Verify final simulation consistency.

    if (
        dispatch.assigned +
        dispatch.unmatched +
        dispatch.fallbackOnly !==
        workloadSummary.donationCount
    ) {

        throw new Error(
            "Dispatch accounting mismatch",
        );
    }


    const expectedAssignmentCount =
        dispatch.assigned +
        recovery.successful;


    if (
        state.assignments.size !==
        expectedAssignmentCount
    ) {

        throw new Error(
            "Simulation assignment accounting mismatch",
        );
    }


    if (
        mode === "BASELINE" &&
        recovery.attempted !== 0
    ) {

        throw new Error(
            "Baseline simulation attempted recovery",
        );
    }


    if (
        recovery.recoveredDeliveredMeals >
        deliveredMeals
    ) {

        throw new Error(
            "Recovered meals exceed total delivered meals",
        );
    }


    if (
        recovery.recoveredOnTimeMeals >
        onTimeMeals
    ) {

        throw new Error(
            "Recovered on-time meals exceed total on-time meals",
        );
    }


    if (
        recovery.successful +
        recovery.noReplacement +
        recovery.fallbackOnly +
        recovery.skipped +
        recovery.staleAssignments !==
        recovery.attempted
    ) {

        throw new Error(
            "Recovery outcome accounting mismatch",
        );
    }


    if (execution.pendingEvents !== 0) {

        throw new Error(
            "Simulation finished with pending events",
        );
    }


    if (occupiedVolunteers !== 0) {

        throw new Error(
            "Simulation finished with occupied volunteers",
        );
    }


    if (reservedNgoCapacity !== 0) {

        throw new Error(
            "Simulation finished with unreleased NGO reservations",
        );
    }


    if (receivedNgoQuantity !== deliveredMeals) {

        throw new Error(
            "Delivered meal accounting mismatch",
        );
    }


    if (
        deliveredMeals >
        workloadSummary.totalMeals
    ) {

        throw new Error(
            "Delivered meals exceed donated meals",
        );
    }


    const executionTimeMs =
        performance.now() - startedAt;


    return {

        scenario: workloadSummary.scenario,

        mode,

        seed: workloadSummary.seed,


        workload: {

            donations:
                workloadSummary.donationCount,

            volunteers:
                workloadSummary.volunteerCount,

            ngos:
                workloadSummary.ngoCount,

            totalMeals:
                workloadSummary.totalMeals,

            totalNgoCapacity:
                workloadSummary.totalNgoCapacity,

            configuredDisruptionProbability:
                workload.config.disruption.probability,
        },


        dispatch,

        responses,

        recovery,

        deliveries: {

            delivered,

            onTimeDeliveries,

            lateDeliveries,

            expiredBeforePickup,

            deliveredMeals,

            onTimeMeals,

            undeliveredMeals:
                workloadSummary.totalMeals -
                deliveredMeals,
        },


        metrics: {

            donationDeliveryRatePercent:
                percentage(
                    delivered,

                    workloadSummary.donationCount,
                ),

            mealDeliveryRatePercent:
                percentage(
                    deliveredMeals,

                    workloadSummary.totalMeals,
                ),

            onTimeMealRatePercent:
                percentage(
                    onTimeMeals,

                    workloadSummary.totalMeals,
                ),

            averageDeliveryMinutes:
                delivered === 0
                    ? null
                    : round(
                        totalDeliveryMinutes /
                        delivered,
                    ),

            averagePredictionErrorMinutes:
                delivered === 0
                    ? null
                    : round(
                        totalAbsoluteErrorMinutes /
                        delivered,
                    ),

            deliveriesPerVolunteer:
                round(
                    delivered /
                    workloadSummary.volunteerCount,
                ),
        },


        resources: {

            availableVolunteers,

            offlineVolunteers,

            occupiedVolunteers,

            reservedNgoCapacity,

            receivedNgoQuantity,
        },


        execution: {

            processedEvents:
                execution.processedEvents,

            pendingEvents:
                execution.pendingEvents,

            simulatedMinutes:
                round(
                    execution.elapsedSimulationMs /
                    60000,
                ),

            executionTimeMs:
                round(executionTimeMs, 3),
        },
    };
}

export async function runBaselineSimulation(
    workload: SimulationWorkload,
): Promise<SimulationResult> {

    return runSimulation(
        workload,

        "BASELINE",
    );
}


export async function runRecoverySimulation(
    workload: SimulationWorkload,
): Promise<SimulationResult> {

    return runSimulation(
        workload,

        "RECOVERY_ENABLED",
    );
}