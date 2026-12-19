import {
    validateSimulationConfig,
} from "./simulation.config.js";

import type {
    SimulationConfig,
} from "./simulation.config.js";


export const DEFAULT_SIMULATION_CONFIG:
    SimulationConfig = validateSimulationConfig({

    name: "Normal Operations",

    seed: 42,

    startTime: "2026-12-25T12:00:00.000Z",

    donationCount: 100,

    volunteerCount: 50,

    ngoCount: 10,

    simulationDurationMinutes: 180,

    donationQuantity: {
        min: 20,
        max: 150,
    },

    volunteerCapacity: {
        min: 50,
        max: 250,
    },

    ngoCapacity: {
        min: 1000,
        max: 2000,
    },

    deliveryWindowMinutes: {
        min: 45,
        max: 120,
    },

    geography: {
        centerLatitude: 19.0760,

        centerLongitude: 72.8777,

        radiusKm: 8,
    },

    disruption: {
        probability: 0.05,

        rejectionWeight: 0.35,

        timeoutWeight: 0.25,

        vehicleBreakdownWeight: 0.15,

        ngoUnavailableWeight: 0.15,

        trafficDisruptionWeight: 0.10,
    },
});


function createScenario(
    overrides: Partial<SimulationConfig>,
): SimulationConfig {

    return validateSimulationConfig({
        ...structuredClone(
            DEFAULT_SIMULATION_CONFIG,
        ),

        ...overrides,
    });
}


export const SIMULATION_SCENARIOS = {

    smoke: createScenario({

        name: "Smoke Test",

        donationCount: 10,

        volunteerCount: 8,

        ngoCount: 3,

        simulationDurationMinutes: 60,

        disruption: {
            ...DEFAULT_SIMULATION_CONFIG.disruption,

            probability: 0.20,
        },
    }),


    normal: createScenario({

        name: "Normal Operations",
    }),


    festive: createScenario({

        name: "Festive Demand",

        donationCount: 500,

        volunteerCount: 150,

        ngoCount: 30,

        simulationDurationMinutes: 240,

        ngoCapacity: {
            min: 1500,
            max: 2500,
        },

        disruption: {
            ...DEFAULT_SIMULATION_CONFIG.disruption,

            probability: 0.15,
        },
    }),


    highDisruption: createScenario({

        name: "High Disruption",

        donationCount: 500,

        volunteerCount: 150,

        ngoCount: 30,

        simulationDurationMinutes: 240,

        ngoCapacity: {
            min: 1500,
            max: 2500,
        },

        disruption: {
            ...DEFAULT_SIMULATION_CONFIG.disruption,

            probability: 0.30,
        },
    }),


    volunteerShortage: createScenario({

        name: "Volunteer Shortage",

        donationCount: 500,

        volunteerCount: 50,

        ngoCount: 30,

        simulationDurationMinutes: 240,

        ngoCapacity: {
            min: 1500,
            max: 2500,
        },

        disruption: {
            ...DEFAULT_SIMULATION_CONFIG.disruption,

            probability: 0.15,
        },
    }),


    ngoShortage: createScenario({

        name: "NGO Capacity Shortage",

        donationCount: 500,

        volunteerCount: 150,

        ngoCount: 10,

        simulationDurationMinutes: 240,

        ngoCapacity: {
            min: 1500,
            max: 2500,
        },

        disruption: {
            ...DEFAULT_SIMULATION_CONFIG.disruption,

            probability: 0.15,
        },
    }),


    noDisruption: createScenario({

        name: "No Disruptions",

        disruption: {
            ...DEFAULT_SIMULATION_CONFIG.disruption,

            probability: 0,
        },
    }),

} as const;


export type SimulationScenarioName =
    keyof typeof SIMULATION_SCENARIOS;


export function getSimulationScenario(
    name: SimulationScenarioName,
): SimulationConfig {

    return structuredClone(
        SIMULATION_SCENARIOS[name],
    );
}