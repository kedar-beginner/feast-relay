import test from "node:test";

import assert from "node:assert/strict";

import {
    generateSimulationWorkload,
    cloneSimulationWorkload,
    summarizeSimulationWorkload,
} from "../src/simulation/simulation.workload.js";

import {
    getSimulationScenario,
} from "../src/simulation/simulation.scenarios.js";

import {
    DEFAULT_RECOVERY_CONFIG,
} from "../src/modules/recovery/recovery.config.js";


test(
    "complete workload should be reproducible",
    () => {

        const config =
            getSimulationScenario("festive");

        const first =
            generateSimulationWorkload(config);

        const second =
            generateSimulationWorkload(config);

        assert.deepEqual(first, second);
    },
);


test(
    "every donation should have a disruption schedule",
    () => {

        const config =
            getSimulationScenario("festive");

        const workload =
            generateSimulationWorkload(config);

        assert.equal(
            workload.disruptionSchedules.size,

            config.donationCount,
        );

        for (const donation of workload.entities.donations) {

            assert.ok(
                workload.disruptionSchedules.has(
                    donation.id,
                ),
            );
        }
    },
);


test(
    "workload summary should contain correct entity counts",
    () => {

        const config =
            getSimulationScenario("normal");

        const workload =
            generateSimulationWorkload(config);

        const summary =
            summarizeSimulationWorkload(workload);

        assert.equal(
            summary.donationCount,
            config.donationCount,
        );

        assert.equal(
            summary.volunteerCount,
            config.volunteerCount,
        );

        assert.equal(
            summary.ngoCount,
            config.ngoCount,
        );

        assert.equal(
            summary.scheduledAttempts,

            config.donationCount *
                (
                    DEFAULT_RECOVERY_CONFIG
                        .maxAutomaticRecoveryAttempts + 1
                ),
        );
    },
);


test(
    "disruption distribution should account for every donation",
    () => {

        const workload =
            generateSimulationWorkload(
                getSimulationScenario("festive"),
            );

        const summary =
            summarizeSimulationWorkload(workload);

        const total = Object.values(
            summary.initialDisruptionsByType,
        ).reduce(
            (sum, count) => sum + count,

            0,
        );

        assert.equal(
            total,
            summary.donationCount,
        );

        assert.equal(
            summary.initialDisruptions,

            total -
                summary.initialDisruptionsByType.NONE,
        );
    },
);


test(
    "no-disruption workload should contain zero initial failures",
    () => {

        const workload =
            generateSimulationWorkload(
                getSimulationScenario("noDisruption"),
            );

        const summary =
            summarizeSimulationWorkload(workload);

        assert.equal(
            summary.initialDisruptions,
            0,
        );

        assert.equal(
            summary.initialDisruptionRatePercent,
            0,
        );
    },
);


test(
    "workload clones should be independent",
    () => {

        const workload =
            generateSimulationWorkload(
                getSimulationScenario("normal"),
            );

        const baseline =
            cloneSimulationWorkload(workload);

        const feastRelay =
            cloneSimulationWorkload(workload);

        assert.deepEqual(
            baseline,
            feastRelay,
        );

        assert.notEqual(
            baseline.entities.donations,

            feastRelay.entities.donations,
        );

        assert.notEqual(
            baseline.entities.donations[0],

            feastRelay.entities.donations[0],
        );

        assert.notEqual(
            baseline.disruptionSchedules,

            feastRelay.disruptionSchedules,
        );

        baseline.config.seed = 999;

        assert.equal(
            feastRelay.config.seed,
            42,
        );

        assert.equal(
            workload.config.seed,
            42,
        );
    },
);


test(
    "workload summary should calculate total meal quantity",
    () => {

        const config =
            getSimulationScenario("normal");

        config.donationQuantity = {
            min: 100,

            max: 100,
        };

        const workload =
            generateSimulationWorkload(config);

        const summary =
            summarizeSimulationWorkload(workload);

        assert.equal(
            summary.totalMeals,

            config.donationCount * 100,
        );
    },
);


test(
    "resource shortages should preserve donation schedules",
    () => {

        const normal =
            getSimulationScenario("festive");

        const shortage =
            getSimulationScenario("volunteerShortage");

        const first =
            generateSimulationWorkload(normal);

        const second =
            generateSimulationWorkload(shortage);

        assert.deepEqual(
            first.entities.donations,

            second.entities.donations,
        );

        assert.deepEqual(
            first.disruptionSchedules,

            second.disruptionSchedules,
        );

        assert.notEqual(
            first.entities.volunteers.length,

            second.entities.volunteers.length,
        );
    },
);