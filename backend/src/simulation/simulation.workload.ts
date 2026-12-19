import {
    validateSimulationConfig,
} from "./simulation.config.js";

import type {
    SimulationConfig,
} from "./simulation.config.js";

import {
    generateSimulationEntities,
} from "./simulation.entities.js";

import type {
    SimulationEntities,
} from "./simulation.entities.js";

import {
    generateDisruptionSchedules,
} from "./simulation.disruptions.js";

import type {
    DisruptionSchedules,
    SimulationDisruption,
} from "./simulation.disruptions.js";


export interface SimulationWorkload {

    readonly config: SimulationConfig;

    readonly entities: SimulationEntities;

    readonly disruptionSchedules:
        DisruptionSchedules;
}


export interface SimulationWorkloadSummary {

    readonly scenario: string;

    readonly seed: number;

    readonly donationCount: number;

    readonly volunteerCount: number;

    readonly ngoCount: number;

    readonly totalMeals: number;

    readonly totalNgoCapacity: number;

    readonly totalVolunteerCapacity: number;

    readonly scheduledAttempts: number;

    readonly initialDisruptions: number;

    readonly initialDisruptionRatePercent: number;

    readonly initialDisruptionsByType:
        Readonly<Record<SimulationDisruption, number>>;
}


export function generateSimulationWorkload(
    input: SimulationConfig,
): SimulationWorkload {

    const config =
        validateSimulationConfig(input);

    const entities =
        generateSimulationEntities(config);

    const disruptionSchedules =
        generateDisruptionSchedules(
            config,

            entities.donations,
        );

    return {
        config,

        entities,

        disruptionSchedules,
    };
}


export function cloneSimulationWorkload(
    workload: SimulationWorkload,
): SimulationWorkload {

    return structuredClone(workload);
}


export function summarizeSimulationWorkload(
    workload: SimulationWorkload,
): SimulationWorkloadSummary {

    const {
        config,
        entities,
        disruptionSchedules,
    } = workload;


    const initialDisruptionsByType:
        Record<SimulationDisruption, number> = {

        NONE: 0,

        VOLUNTEER_DECLINED: 0,

        ACCEPTANCE_TIMEOUT: 0,

        VEHICLE_BREAKDOWN: 0,

        NGO_UNAVAILABLE: 0,

        TRAFFIC_DISRUPTION: 0,
    };


    let scheduledAttempts = 0;

    let initialDisruptions = 0;


    for (const donation of entities.donations) {

        const schedule =
            disruptionSchedules.get(
                donation.id,
            );

        if (!schedule) {
            throw new Error(
                `Missing disruption schedule for ${donation.id}`,
            );
        }

        scheduledAttempts +=
            schedule.attempts.length;

        const firstAttempt =
            schedule.attempts[0];

        if (!firstAttempt) {
            throw new Error(
                `Missing initial attempt for ${donation.id}`,
            );
        }

        initialDisruptionsByType[
            firstAttempt.disruption
        ]++;

        if (firstAttempt.disruption !== "NONE") {
            initialDisruptions++;
        }
    }


    const totalMeals =
        entities.donations.reduce(
            (sum, donation) =>
                sum + donation.quantity,

            0,
        );


    const totalNgoCapacity =
        entities.ngos.reduce(
            (sum, ngo) =>
                sum + ngo.totalCapacity,

            0,
        );


    const totalVolunteerCapacity =
        entities.volunteers.reduce(
            (sum, volunteer) =>
                sum + volunteer.capacity,

            0,
        );


    return {

        scenario: config.name,

        seed: config.seed,

        donationCount:
            entities.donations.length,

        volunteerCount:
            entities.volunteers.length,

        ngoCount:
            entities.ngos.length,

        totalMeals,

        totalNgoCapacity,

        totalVolunteerCapacity,

        scheduledAttempts,

        initialDisruptions,

        initialDisruptionRatePercent:
            entities.donations.length === 0
                ? 0
                : Number(
                    (
                        initialDisruptions /
                        entities.donations.length *
                        100
                    ).toFixed(2),
                ),

        initialDisruptionsByType,
    };
}