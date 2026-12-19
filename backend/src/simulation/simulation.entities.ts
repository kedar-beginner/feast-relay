import type {
    Donation,
} from "../modules/donations/donation.types.js";

import type {
    Volunteer,
} from "../modules/volunteers/volunteer.types.js";

import type {
    Ngo,
} from "../modules/ngos/ngo.types.js";

import {
    SeededRandom,
} from "./seeded-random.js";

import {
    generateSimulationLocation,
} from "./simulation.geo.js";

import type {
    SimulationConfig,
} from "./simulation.config.js";


const MINUTE_MS = 60_000;


const FOOD_ITEMS = [

    {
        name: "Vegetable Biryani",

        type: "VEG",
    },

    {
        name: "Dal and Rice",

        type: "VEG",
    },

    {
        name: "Paneer Pulao",

        type: "VEG",
    },

    {
        name: "Chicken Biryani",

        type: "NON_VEG",
    },

    {
        name: "Vegetable Khichdi",

        type: "VEGAN",
    },

    {
        name: "Rice and Chickpea Curry",

        type: "VEGAN",
    },

] as const;


const VEHICLES = [
    "BICYCLE",
    "BIKE",
    "CAR",
    "VAN",
    "TRUCK",
] as const;


export interface SimulationEntities {

    readonly donations: readonly Donation[];

    readonly volunteers: readonly Volunteer[];

    readonly ngos: readonly Ngo[];
}


function deterministicId(
    category: number,

    index: number,
): string {

    const prefix = category
        .toString(16)
        .padStart(8, "0");

    const suffix = index
        .toString(16)
        .padStart(12, "0");

    return `${prefix}-0000-4000-8000-${suffix}`;
}


function createRandomStream(
    seed: number,

    stream: number,
): SeededRandom {

    const derivedSeed =
        (seed ^ Math.imul(
            stream,
            0x9E3779B9,
        )) >>> 0;

    return new SeededRandom(derivedSeed);
}


export function generateDonations(
    config: SimulationConfig,
): Donation[] {

    const random = createRandomStream(
        config.seed,
        1,
    );

    const startTime =
        Date.parse(config.startTime);

    const donations: Donation[] = [];


    for (
        let index = 1;

        index <= config.donationCount;

        index++
    ) {

        const location =
            generateSimulationLocation(
                random,
                config.geography,
            );

        const food = random.pick(FOOD_ITEMS);

        const quantity = random.integer(
            config.donationQuantity.min,
            config.donationQuantity.max,
        );

        const arrivalOffset = random.integer(
            0,

            config.simulationDurationMinutes *
                MINUTE_MS - 1,
        );

        const createdAt =
            startTime + arrivalOffset;

        const deliveryWindow = random.integer(
            config.deliveryWindowMinutes.min,

            config.deliveryWindowMinutes.max,
        );

        const pickupDelay = random.integer(
            0,

            Math.min(
                15,

                deliveryWindow - 1,
            ),
        );

        const donation: Donation = {

            id: deterministicId(1, index),

            donorName:
                `Festival Kitchen ${index}`,

            foodName: food.name,

            foodType: food.type,

            quantity,

            latitude: location.latitude,

            longitude: location.longitude,

            pickupAddress:
                `Synthetic Pickup Point ${index}`,

            pickupAvailableAt:
                new Date(
                    createdAt +
                    pickupDelay * MINUTE_MS,
                ).toISOString(),

            deliveryDeadline:
                new Date(
                    createdAt +
                    deliveryWindow * MINUTE_MS,
                ).toISOString(),

            status: "AVAILABLE",

            createdAt:
                new Date(createdAt).toISOString(),

            updatedAt:
                new Date(createdAt).toISOString(),
        };

        donations.push(donation);
    }


    donations.sort(
        (first, second) =>

            Date.parse(first.createdAt) -
            Date.parse(second.createdAt) ||

            first.id.localeCompare(second.id),
    );

    return donations;
}


export function generateVolunteers(
    config: SimulationConfig,
): Volunteer[] {

    const random = createRandomStream(
        config.seed,
        2,
    );

    const volunteers: Volunteer[] = [];


    for (
        let index = 1;

        index <= config.volunteerCount;

        index++
    ) {

        const location =
            generateSimulationLocation(
                random,

                config.geography,
            );

        const volunteer: Volunteer = {

            id: deterministicId(2, index),

            name: `Simulation Volunteer ${index}`,

            phone:
                `SIM-${String(index).padStart(6, "0")}`,

            vehicleType: random.pick(VEHICLES),

            capacity: random.integer(
                config.volunteerCapacity.min,

                config.volunteerCapacity.max,
            ),

            latitude: location.latitude,

            longitude: location.longitude,

            status: "AVAILABLE",

            createdAt: config.startTime,

            updatedAt: config.startTime,
        };

        volunteers.push(volunteer);
    }

    return volunteers;
}


export function generateNgos(
    config: SimulationConfig,
): Ngo[] {

    const random = createRandomStream(
        config.seed,
        3,
    );

    const ngos: Ngo[] = [];


    for (
        let index = 1;

        index <= config.ngoCount;

        index++
    ) {

        const location =
            generateSimulationLocation(
                random,

                config.geography,
            );

        const acceptedFoodTypes:
            Ngo["acceptedFoodTypes"] =

            random.chance(0.70)

                ? ["VEG", "NON_VEG", "VEGAN"]

                : ["VEG", "VEGAN"];


        const ngo: Ngo = {

            id: deterministicId(3, index),

            name: `Community Food Center ${index}`,

            address:
                `Synthetic NGO Location ${index}`,

            latitude: location.latitude,

            longitude: location.longitude,

            totalCapacity: random.integer(
                config.ngoCapacity.min,

                config.ngoCapacity.max,
            ),

            reservedCapacity: 0,

            receivedQuantity: 0,

            acceptedFoodTypes,

            status: "ACTIVE",

            createdAt: config.startTime,

            updatedAt: config.startTime,
        };

        ngos.push(ngo);
    }

    return ngos;
}


export function generateSimulationEntities(
    config: SimulationConfig,
): SimulationEntities {

    return {

        donations:
            generateDonations(config),

        volunteers:
            generateVolunteers(config),

        ngos:
            generateNgos(config),
    };
}