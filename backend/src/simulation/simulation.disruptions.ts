import {
    SeededRandom,
} from "./seeded-random.js";

import type {
    SimulationConfig,
} from "./simulation.config.js";

import type {
    Donation,
} from "../modules/donations/donation.types.js";

import {
    DEFAULT_RECOVERY_CONFIG,
} from "../modules/recovery/recovery.config.js";


export const SIMULATION_DISRUPTIONS = [

    "NONE",

    "VOLUNTEER_DECLINED",

    "ACCEPTANCE_TIMEOUT",

    "VEHICLE_BREAKDOWN",

    "NGO_UNAVAILABLE",

    "TRAFFIC_DISRUPTION",

] as const;


export type SimulationDisruption =
    typeof SIMULATION_DISRUPTIONS[number];


export interface SimulationAttempt {

    readonly attemptNumber: number;

    readonly disruption: SimulationDisruption;

    readonly responseDelaySeconds: number;
}


export interface DonationDisruptionSchedule {

    readonly donationId: string;

    readonly attempts: readonly SimulationAttempt[];
}


export type DisruptionSchedules =
    ReadonlyMap<string, DonationDisruptionSchedule>;


function createAttemptSeed(
    seed: number,

    donationId: string,

    attemptNumber: number,
): number {

    const key =
        `${seed}:${donationId}:${attemptNumber}`;

    let value = 2166136261;

    for (let index = 0; index < key.length; index++) {

        value ^= key.charCodeAt(index);

        value = Math.imul(
            value,
            16777619,
        );
    }

    return value >>> 0;
}


function selectDisruption(
    probabilityRoll: number,

    categoryRoll: number,

    config: SimulationConfig["disruption"],
): SimulationDisruption {

    if (probabilityRoll >= config.probability) {
        return "NONE";
    }

    let cumulative = config.rejectionWeight;

    if (categoryRoll < cumulative) {
        return "VOLUNTEER_DECLINED";
    }

    cumulative += config.timeoutWeight;

    if (categoryRoll < cumulative) {
        return "ACCEPTANCE_TIMEOUT";
    }

    cumulative += config.vehicleBreakdownWeight;

    if (categoryRoll < cumulative) {
        return "VEHICLE_BREAKDOWN";
    }

    cumulative += config.ngoUnavailableWeight;

    if (categoryRoll < cumulative) {
        return "NGO_UNAVAILABLE";
    }

    return "TRAFFIC_DISRUPTION";
}


export function generateSimulationAttempt(
    config: SimulationConfig,

    donationId: string,

    attemptNumber: number,
): SimulationAttempt {

    if (
        !Number.isSafeInteger(attemptNumber) ||
        attemptNumber < 1
    ) {
        throw new RangeError(
            "Attempt number must be a positive integer",
        );
    }

    if (donationId.trim().length === 0) {
        throw new Error(
            "Donation ID cannot be empty",
        );
    }

    const attemptSeed = createAttemptSeed(
        config.seed,

        donationId,

        attemptNumber,
    );

    const random = new SeededRandom(
        attemptSeed,
    );

    const probabilityRoll = random.next();

    const categoryRoll = random.next();

    const responseDelaySeconds =
        random.integer(15, 120);

    const disruption = selectDisruption(
        probabilityRoll,

        categoryRoll,

        config.disruption,
    );

    return {
        attemptNumber,

        disruption,

        responseDelaySeconds,
    };
}


export function generateDonationDisruptionSchedule(
    config: SimulationConfig,

    donationId: string,

    maximumRecoveryAttempts: number =
        DEFAULT_RECOVERY_CONFIG
            .maxAutomaticRecoveryAttempts,
): DonationDisruptionSchedule {

    if (
        !Number.isSafeInteger(maximumRecoveryAttempts) ||
        maximumRecoveryAttempts < 0 ||
        maximumRecoveryAttempts > 100
    ) {
        throw new RangeError(
            "Invalid maximum recovery attempts",
        );
    }

    const attempts: SimulationAttempt[] = [];

    const maximumAttempts =
        maximumRecoveryAttempts + 1;

    for (
        let attempt = 1;

        attempt <= maximumAttempts;

        attempt++
    ) {

        attempts.push(
            generateSimulationAttempt(
                config,

                donationId,

                attempt,
            ),
        );
    }

    return {
        donationId,

        attempts,
    };
}


export function generateDisruptionSchedules(
    config: SimulationConfig,

    donations: readonly Pick<Donation, "id">[],
): DisruptionSchedules {

    const schedules =
        new Map<string, DonationDisruptionSchedule>();

    for (const donation of donations) {

        if (schedules.has(donation.id)) {
            throw new Error(
                `Duplicate simulation donation: ${donation.id}`,
            );
        }

        const schedule =
            generateDonationDisruptionSchedule(
                config,

                donation.id,
            );

        schedules.set(
            donation.id,

            schedule,
        );
    }

    return schedules;
}


export function getSimulationAttempt(
    schedules: DisruptionSchedules,

    donationId: string,

    attemptNumber: number,
): SimulationAttempt {

    if (
        !Number.isSafeInteger(attemptNumber) ||
        attemptNumber < 1
    ) {
        throw new RangeError(
            "Attempt number must be a positive integer",
        );
    }

    const schedule = schedules.get(donationId);

    if (!schedule) {
        throw new Error(
            `Missing disruption schedule for ${donationId}`,
        );
    }

    const attempt =
        schedule.attempts[attemptNumber - 1];

    if (!attempt) {
        throw new RangeError(
            "Simulation attempt exceeds configured limit",
        );
    }

    return attempt;
}