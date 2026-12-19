import test from "node:test";

import assert from "node:assert/strict";

import {
    runBaselineSimulation,
} from "../src/simulation/simulation.runner.js";

import {
    generateSimulationWorkload,
} from "../src/simulation/simulation.workload.js";

import {
    getSimulationScenario,
} from "../src/simulation/simulation.scenarios.js";

import {
    database as applicationDatabase,
} from "../src/database/database.instance.js";


function createControlledWorkload() {

    const config =
        getSimulationScenario("smoke");


    config.donationCount = 5;

    config.volunteerCount = 10;

    config.ngoCount = 3;


    config.donationQuantity = {
        min: 100,
        max: 100,
    };


    config.volunteerCapacity = {
        min: 200,
        max: 200,
    };


    config.ngoCapacity = {
        min: 1000,
        max: 1000,
    };


    config.deliveryWindowMinutes = {
        min: 120,
        max: 120,
    };


    config.geography.radiusKm = 0.5;

    config.disruption.probability = 0;


    const workload =
        generateSimulationWorkload(config);


    return {

        ...workload,

        entities: {

            ...workload.entities,

            donations:
                workload.entities.donations.map(
                    (donation) => ({

                        ...donation,

                        foodType: "VEG" as const,
                    }),
                ),
        },
    };
}


test(
    "baseline simulation should complete successfully",

    async () => {

        const result =
            await runBaselineSimulation(
                createControlledWorkload(),
            );

        assert.equal(result.mode, "BASELINE");

        assert.equal(result.workload.donations, 5);

        assert.equal(result.execution.pendingEvents, 0);

        assert.ok(
            result.execution.processedEvents > 0,
        );
    },
);


test(
    "controlled workload should deliver every donation",

    async () => {

        const result =
            await runBaselineSimulation(
                createControlledWorkload(),
            );

        assert.equal(result.dispatch.assigned, 5);

        assert.equal(result.dispatch.unmatched, 0);

        assert.equal(result.responses.accepted, 5);

        assert.equal(result.deliveries.delivered, 5);

        assert.equal(
            result.deliveries.deliveredMeals,
            500,
        );

        assert.equal(
            result.deliveries.onTimeMeals,
            500,
        );

        assert.equal(
            result.metrics.onTimeMealRatePercent,
            100,
        );
    },
);


test(
    "baseline should release all resources after delivery",

    async () => {

        const result =
            await runBaselineSimulation(
                createControlledWorkload(),
            );

        assert.equal(
            result.resources.occupiedVolunteers,
            0,
        );

        assert.equal(
            result.resources.reservedNgoCapacity,
            0,
        );

        assert.equal(
            result.resources.receivedNgoQuantity,
            500,
        );

        assert.equal(
            result.resources.availableVolunteers,
            10,
        );
    },
);


test(
    "baseline should not recover rejected assignments",

    async () => {

        const config =
            getSimulationScenario("smoke");

        config.donationCount = 5;

        config.volunteerCount = 10;

        config.geography.radiusKm = 0.5;

        config.donationQuantity = {
            min: 50,
            max: 50,
        };

        config.volunteerCapacity = {
            min: 200,
            max: 200,
        };

        config.deliveryWindowMinutes = {
            min: 120,
            max: 120,
        };

        config.disruption = {

            probability: 1,

            rejectionWeight: 1,

            timeoutWeight: 0,

            vehicleBreakdownWeight: 0,

            ngoUnavailableWeight: 0,

            trafficDisruptionWeight: 0,
        };


        const workload =
            generateSimulationWorkload(config);


        const result =
            await runBaselineSimulation({

                ...workload,

                entities: {

                    ...workload.entities,

                    donations:
                        workload.entities.donations.map(
                            (donation) => ({

                                ...donation,

                                foodType: "VEG" as const,
                            }),
                        ),
                },
            });


        assert.equal(result.dispatch.assigned, 5);

        assert.equal(result.responses.rejected, 5);

        assert.equal(result.deliveries.delivered, 0);

        assert.equal(
            result.deliveries.deliveredMeals,
            0,
        );

        assert.equal(
            result.metrics.onTimeMealRatePercent,
            0,
        );

        assert.equal(
            result.metrics.averageDeliveryMinutes,
            null,
        );
    },
);


test(
    "insufficient volunteer capacity should prevent matching",

    async () => {

        const workload =
            createControlledWorkload();


        const result =
            await runBaselineSimulation({

                ...workload,

                entities: {

                    ...workload.entities,

                    volunteers:
                        workload.entities.volunteers.map(
                            (volunteer) => ({

                                ...volunteer,

                                capacity: 1,
                            }),
                        ),
                },
            });


        assert.equal(result.dispatch.assigned, 0);

        assert.equal(result.dispatch.unmatched, 5);

        assert.equal(result.deliveries.delivered, 0);

        assert.equal(
            result.deliveries.undeliveredMeals,
            500,
        );
    },
);


test(
    "baseline should preserve original simulation workload",

    async () => {

        const workload =
            createControlledWorkload();

        const before =
            structuredClone(workload);

        await runBaselineSimulation(workload);

        assert.deepEqual(workload, before);
    },
);


test(
    "baseline should not mutate the application database",

    async () => {

        const before =
            applicationDatabase.snapshot();

        await runBaselineSimulation(
            createControlledWorkload(),
        );

        assert.deepEqual(
            applicationDatabase.snapshot(),

            before,
        );
    },
);


test(
    "same workload should produce reproducible business outcomes",

    async () => {

        const workload =
            generateSimulationWorkload(
                getSimulationScenario("smoke"),
            );


        const first =
            await runBaselineSimulation(workload);

        const second =
            await runBaselineSimulation(workload);


        assert.deepEqual(
            first.dispatch,
            second.dispatch,
        );

        assert.deepEqual(
            first.responses,
            second.responses,
        );

        assert.deepEqual(
            first.deliveries,
            second.deliveries,
        );

        assert.deepEqual(
            first.metrics,
            second.metrics,
        );

        assert.deepEqual(
            first.resources,
            second.resources,
        );

        assert.equal(
            first.execution.processedEvents,

            second.execution.processedEvents,
        );

        assert.equal(
            first.execution.simulatedMinutes,

            second.execution.simulatedMinutes,
        );
    },
);


test(
    "baseline should preserve meal accounting invariants",

    async () => {

        const workload =
            generateSimulationWorkload(
                getSimulationScenario("smoke"),
            );

        const result =
            await runBaselineSimulation(workload);


        assert.equal(
            result.deliveries.deliveredMeals +
                result.deliveries.undeliveredMeals,

            result.workload.totalMeals,
        );

        assert.equal(
            result.deliveries.onTimeDeliveries +
                result.deliveries.lateDeliveries,

            result.deliveries.delivered,
        );

        assert.equal(
            result.resources.receivedNgoQuantity,

            result.deliveries.deliveredMeals,
        );

        assert.ok(
            result.deliveries.onTimeMeals <=
                result.deliveries.deliveredMeals,
        );
    },
);


test(
    "baseline should account for every donation",

    async () => {

        const result =
            await runBaselineSimulation(
                generateSimulationWorkload(
                    getSimulationScenario("smoke"),
                ),
            );


        assert.equal(
            result.dispatch.assigned +
                result.dispatch.unmatched +
                result.dispatch.fallbackOnly,

            result.workload.donations,
        );

        assert.equal(
            result.resources.availableVolunteers +
                result.resources.offlineVolunteers +
                result.resources.occupiedVolunteers,

            result.workload.volunteers,
        );
    },
);