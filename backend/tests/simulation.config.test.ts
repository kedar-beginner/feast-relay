import test from "node:test";

import assert from "node:assert/strict";

import {
    validateSimulationConfig,
} from "../src/simulation/simulation.config.js";

import {
    DEFAULT_SIMULATION_CONFIG,
    SIMULATION_SCENARIOS,
    getSimulationScenario,
} from "../src/simulation/simulation.scenarios.js";


test(
    "default simulation configuration should be valid",
    () => {

        assert.doesNotThrow(
            () => validateSimulationConfig(
                DEFAULT_SIMULATION_CONFIG,
            ),
        );
    },
);


test(
    "all benchmark scenarios should be valid",
    () => {

        for (
            const scenario of
            Object.values(SIMULATION_SCENARIOS)
        ) {

            assert.doesNotThrow(
                () => validateSimulationConfig(
                    scenario,
                ),
            );
        }
    },
);


test(
    "simulation should reject negative donation count",
    () => {

        assert.throws(
            () => validateSimulationConfig({
                ...DEFAULT_SIMULATION_CONFIG,

                donationCount: -10,
            }),
        );
    },
);


test(
    "simulation should reject invalid donation range",
    () => {

        assert.throws(
            () => validateSimulationConfig({
                ...DEFAULT_SIMULATION_CONFIG,

                donationQuantity: {
                    min: 200,
                    max: 50,
                },
            }),
        );
    },
);


test(
    "simulation should reject invalid probability",
    () => {

        assert.throws(
            () => validateSimulationConfig({
                ...DEFAULT_SIMULATION_CONFIG,

                disruption: {
                    ...DEFAULT_SIMULATION_CONFIG
                        .disruption,

                    probability: 1.5,
                },
            }),
        );
    },
);


test(
    "disruption weights must sum to one",
    () => {

        assert.throws(
            () => validateSimulationConfig({
                ...DEFAULT_SIMULATION_CONFIG,

                disruption: {
                    ...DEFAULT_SIMULATION_CONFIG
                        .disruption,

                    rejectionWeight: 0.90,
                },
            }),
        );
    },
);


test(
    "invalid geographic coordinates should be rejected",
    () => {

        assert.throws(
            () => validateSimulationConfig({
                ...DEFAULT_SIMULATION_CONFIG,

                geography: {
                    ...DEFAULT_SIMULATION_CONFIG
                        .geography,

                    centerLatitude: 120,
                },
            }),
        );
    },
);


test(
    "invalid simulation timestamp should be rejected",
    () => {

        assert.throws(
            () => validateSimulationConfig({
                ...DEFAULT_SIMULATION_CONFIG,

                startTime: "invalid-date",
            }),
        );
    },
);


test(
    "simulation scenarios should return independent copies",
    () => {

        const first =
            getSimulationScenario("normal");

        const second =
            getSimulationScenario("normal");

        first.disruption.probability = 0.99;

        assert.equal(
            second.disruption.probability,
            0.05,
        );

        assert.equal(
            DEFAULT_SIMULATION_CONFIG
                .disruption.probability,
            0.05,
        );
    },
);


test(
    "no disruption scenario should disable disruptions",
    () => {

        const scenario =
            getSimulationScenario("noDisruption");

        assert.equal(
            scenario.disruption.probability,
            0,
        );
    },
);