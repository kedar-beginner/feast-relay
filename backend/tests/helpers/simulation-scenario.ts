import {
    getSimulationScenario,
} from "../../src/simulation/simulation.scenarios.js";

import {
    generateSimulationWorkload,
} from "../../src/simulation/simulation.workload.js";

import {
    createSimulationEnvironment,
} from "../../src/simulation/simulation.environment.js";

import {
    registerSimulationDonation,
    dispatchSimulationDonation,
} from "../../src/simulation/simulation.dispatch.js";

import type {
    SimulationDisruption,
} from "../../src/simulation/simulation.disruptions.js";


export interface SimulationScenarioOptions {

    readonly disruption?: SimulationDisruption;

    readonly responseDelaySeconds?: number;

    readonly volunteerCount?: number;

    readonly ngoCount?: number;
}


export async function createAssignedSimulationScenario(
    options: SimulationScenarioOptions = {},
) {

    const config =
        getSimulationScenario("smoke");


    config.donationCount = 1;

    config.volunteerCount =
        options.volunteerCount ?? 1;

    config.ngoCount =
        options.ngoCount ?? 1;


    config.donationQuantity = {
        min: 100,
        max: 100,
    };


    config.volunteerCapacity = {
        min: 200,
        max: 200,
    };


    config.ngoCapacity = {
        min: 500,
        max: 500,
    };


    config.deliveryWindowMinutes = {
        min: 120,
        max: 120,
    };


    config.geography.radiusKm = 0.5;


    const workload =
        generateSimulationWorkload(config);


    const originalDonation =
        workload.entities.donations[0]!;


    const donation = {

        ...originalDonation,

        foodType: "VEG" as const,

        pickupAvailableAt:
            originalDonation.createdAt,
    };


    const schedules =
        new Map(workload.disruptionSchedules);


    const schedule = schedules.get(
        donation.id,
    );

    if (!schedule) {
        throw new Error(
            "Missing test disruption schedule",
        );
    }


    schedules.set(
        donation.id,

        {
            ...schedule,

            attempts:
                schedule.attempts.map(
                    (attempt) => ({

                        ...attempt,

                        disruption:
                            attempt.attemptNumber === 1
                                ? options.disruption ?? "NONE"
                                : "NONE" as const,

                        responseDelaySeconds:
                            attempt.attemptNumber === 1
                                ? options.responseDelaySeconds ?? 30
                                : 30,
                    }),
                ),
        },
    );


    const environment =
        createSimulationEnvironment({

            ...workload,

            entities: {

                ...workload.entities,

                donations: [donation],
            },

            disruptionSchedules: schedules,
        });


    environment.clock.advanceTo(
        Date.parse(donation.createdAt),
    );


    registerSimulationDonation(
        environment,

        donation,
    );


    const dispatch =
        await dispatchSimulationDonation(
            environment,

            donation.id,
        );


    if (dispatch.outcome !== "ASSIGNED") {
        throw new Error(
            "Failed to create controlled simulation assignment",
        );
    }


    return {

        environment,

        donation,

        assignment: dispatch.assignment,
    };
}