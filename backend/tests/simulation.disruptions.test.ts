import test from "node:test";

import assert from "node:assert/strict";

import {
    generateSimulationAttempt,
    generateDonationDisruptionSchedule,
    generateDisruptionSchedules,
    getSimulationAttempt,
} from "../src/simulation/simulation.disruptions.js";

import {
    getSimulationScenario,
} from "../src/simulation/simulation.scenarios.js";

import {
    generateDonations,
} from "../src/simulation/simulation.entities.js";

import {
    DEFAULT_RECOVERY_CONFIG,
} from "../src/modules/recovery/recovery.config.js";


test(
    "same donation and attempt should produce identical disruptions",
    () => {

        const config =
            getSimulationScenario("festive");

        const first = generateSimulationAttempt(
            config,
            "D1",
            1,
        );

        const second = generateSimulationAttempt(
            config,
            "D1",
            1,
        );

        assert.deepEqual(first, second);
    },
);


test(
    "schedule should include original and recovery attempts",
    () => {

        const config =
            getSimulationScenario("normal");

        const schedule =
            generateDonationDisruptionSchedule(
                config,
                "D1",
            );

        assert.equal(
            schedule.attempts.length,

            DEFAULT_RECOVERY_CONFIG
                .maxAutomaticRecoveryAttempts + 1,
        );
    },
);


test(
    "zero recovery attempts should generate one original attempt",
    () => {

        const config =
            getSimulationScenario("normal");

        const schedule =
            generateDonationDisruptionSchedule(
                config,
                "D1",
                0,
            );

        assert.equal(schedule.attempts.length, 1);

        assert.equal(
            schedule.attempts[0]?.attemptNumber,
            1,
        );
    },
);


test(
    "zero disruption probability should generate no disruptions",
    () => {

        const config =
            getSimulationScenario("noDisruption");

        for (let index = 0; index < 1000; index++) {

            const attempt =
                generateSimulationAttempt(
                    config,
                    `D${index}`,
                    1,
                );

            assert.equal(
                attempt.disruption,
                "NONE",
            );
        }
    },
);


test(
    "probability one should always generate a disruption",
    () => {

        const config =
            getSimulationScenario("normal");

        config.disruption.probability = 1;

        for (let index = 0; index < 1000; index++) {

            const attempt =
                generateSimulationAttempt(
                    config,
                    `D${index}`,
                    1,
                );

            assert.notEqual(
                attempt.disruption,
                "NONE",
            );
        }
    },
);


test(
    "single category weight should select only that category",
    () => {

        const config =
            getSimulationScenario("normal");

        config.disruption = {

            probability: 1,

            rejectionWeight: 0,

            timeoutWeight: 1,

            vehicleBreakdownWeight: 0,

            ngoUnavailableWeight: 0,

            trafficDisruptionWeight: 0,
        };

        for (let index = 0; index < 1000; index++) {

            const attempt =
                generateSimulationAttempt(
                    config,
                    `D${index}`,
                    1,
                );

            assert.equal(
                attempt.disruption,
                "ACCEPTANCE_TIMEOUT",
            );
        }
    },
);


test(
    "donation ordering should not affect schedules",
    () => {

        const config =
            getSimulationScenario("normal");

        const donations =
            generateDonations(config);

        const first =
            generateDisruptionSchedules(
                config,
                donations,
            );

        const second =
            generateDisruptionSchedules(
                config,
                [...donations].reverse(),
            );

        for (const donation of donations) {

            assert.deepEqual(
                first.get(donation.id),

                second.get(donation.id),
            );
        }
    },
);


test(
    "increasing probability should preserve existing disruptions",
    () => {

        const low =
            getSimulationScenario("normal");

        const high =
            getSimulationScenario("normal");

        low.disruption.probability = 0.15;

        high.disruption.probability = 0.30;

        let existingDisruptions = 0;

        for (let index = 0; index < 1000; index++) {

            const first =
                generateSimulationAttempt(
                    low,
                    `D${index}`,
                    1,
                );

            const second =
                generateSimulationAttempt(
                    high,
                    `D${index}`,
                    1,
                );

            if (first.disruption !== "NONE") {

                existingDisruptions++;

                assert.equal(
                    first.disruption,
                    second.disruption,
                );
            }

            assert.equal(
                first.responseDelaySeconds,

                second.responseDelaySeconds,
            );
        }

        assert.ok(existingDisruptions > 0);
    },
);


test(
    "response delay should remain within configured model bounds",
    () => {

        const config =
            getSimulationScenario("normal");

        for (let index = 0; index < 1000; index++) {

            const attempt =
                generateSimulationAttempt(
                    config,
                    `D${index}`,
                    1,
                );

            assert.ok(
                attempt.responseDelaySeconds >= 15,
            );

            assert.ok(
                attempt.responseDelaySeconds <= 120,
            );
        }
    },
);


test(
    "duplicate donation IDs should be rejected",
    () => {

        const config =
            getSimulationScenario("normal");

        assert.throws(
            () =>
                generateDisruptionSchedules(
                    config,

                    [
                        { id: "D1" },

                        { id: "D1" },
                    ],
                ),

            /Duplicate simulation donation/,
        );
    },
);


test(
    "missing disruption schedule should throw",
    () => {

        assert.throws(
            () =>
                getSimulationAttempt(
                    new Map(),

                    "unknown-donation",

                    1,
                ),

            /Missing disruption schedule/,
        );
    },
);


test(
    "attempt lookup should reject out-of-range attempts",
    () => {

        const config =
            getSimulationScenario("normal");

        const schedules =
            generateDisruptionSchedules(
                config,

                [{ id: "D1" }],
            );

        assert.throws(
            () =>
                getSimulationAttempt(
                    schedules,
                    "D1",
                    0,
                ),
        );

        assert.throws(
            () =>
                getSimulationAttempt(
                    schedules,
                    "D1",
                    1000,
                ),
        );
    },
);


test(
    "observed disruption rate should approximate configured probability",
    () => {

        const config =
            getSimulationScenario("normal");

        config.disruption.probability = 0.20;

        const samples = 20000;

        let disruptions = 0;

        for (let index = 0; index < samples; index++) {

            const attempt =
                generateSimulationAttempt(
                    config,

                    `D${index}`,

                    1,
                );

            if (attempt.disruption !== "NONE") {
                disruptions++;
            }
        }

        const observed = disruptions / samples;

        assert.ok(
            Math.abs(observed - 0.20) < 0.02,

            `Observed disruption rate: ${observed}`,
        );
    },
);