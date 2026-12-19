import test from "node:test";

import assert from "node:assert/strict";

import {
    runBaselineSimulation,
    runRecoverySimulation,
} from "../src/simulation/simulation.runner.js";

import {
    generateSimulationWorkload,
} from "../src/simulation/simulation.workload.js";

import {
    getSimulationScenario,
} from "../src/simulation/simulation.scenarios.js";

import type {
    SimulationDisruption,
} from "../src/simulation/simulation.disruptions.js";

import {
    DEFAULT_RECOVERY_CONFIG,
} from "../src/modules/recovery/recovery.config.js";


function createControlledWorkload(
    disruptions: readonly SimulationDisruption[],

    volunteerCount: number = 6,

    ngoCount: number = 3,
) {

    const config =
        getSimulationScenario("smoke");


    config.donationCount = 1;

    config.volunteerCount = volunteerCount;

    config.ngoCount = ngoCount;


    config.geography.radiusKm = 0.5;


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


    const workload =
        generateSimulationWorkload(config);


    const donation =
        workload.entities.donations[0]!;


    const schedules =
        new Map(
            workload.disruptionSchedules,
        );


    const originalSchedule =
        schedules.get(donation.id);


    assert.ok(originalSchedule);


    schedules.set(
        donation.id,

        {
            ...originalSchedule,

            attempts:
                originalSchedule.attempts.map(
                    (attempt, index) => ({

                        ...attempt,

                        disruption:
                            disruptions[index] ??
                            "NONE",

                        responseDelaySeconds: 30,
                    }),
                ),
        },
    );


    return {

        ...workload,

        entities: {

            ...workload.entities,

            donations: [

                {
                    ...donation,

                    foodType: "VEG" as const,

                    pickupAvailableAt:
                        donation.createdAt,
                },
            ],
        },

        disruptionSchedules: schedules,
    };
}


test(
    "baseline should fail after rejection while recovery succeeds",

    async () => {

        const workload =
            createControlledWorkload([
                "VOLUNTEER_DECLINED",
                "NONE",
            ]);


        const baseline =
            await runBaselineSimulation(
                workload,
            );


        const recovery =
            await runRecoverySimulation(
                workload,
            );


        assert.equal(
            baseline.deliveries.deliveredMeals,
            0,
        );

        assert.equal(
            recovery.deliveries.deliveredMeals,
            100,
        );

        assert.equal(
            recovery.recovery.successful,
            1,
        );

        assert.equal(
            recovery.recovery.recoveredOnTimeMeals,
            100,
        );

        assert.equal(
            recovery.metrics.onTimeMealRatePercent,
            100,
        );
    },
);


test(
    "timeout should automatically trigger replacement",

    async () => {

        const workload =
            createControlledWorkload([
                "ACCEPTANCE_TIMEOUT",
                "NONE",
            ]);


        const result =
            await runRecoverySimulation(
                workload,
            );


        assert.equal(result.responses.timedOut, 1);

        assert.equal(result.recovery.successful, 1);

        assert.equal(result.deliveries.delivered, 1);

        assert.equal(
            result.resources.offlineVolunteers,
            1,
        );

        assert.equal(
            result.resources.reservedNgoCapacity,
            0,
        );
    },
);


test(
    "vehicle breakdown should recover using another volunteer",

    async () => {

        const workload =
            createControlledWorkload([
                "VEHICLE_BREAKDOWN",
                "NONE",
            ]);


        const result =
            await runRecoverySimulation(
                workload,
            );


        assert.equal(result.responses.cancelled, 1);

        assert.equal(result.recovery.successful, 1);

        assert.equal(
            result.resources.offlineVolunteers,
            1,
        );

        assert.equal(
            result.deliveries.onTimeMeals,
            100,
        );
    },
);


test(
    "NGO unavailability should recover using another NGO",

    async () => {

        const workload =
            createControlledWorkload(
                [
                    "NGO_UNAVAILABLE",
                    "NONE",
                ],

                1,

                2,
            );


        const result =
            await runRecoverySimulation(
                workload,
            );


        assert.equal(result.recovery.successful, 1);

        assert.equal(
            result.deliveries.deliveredMeals,
            100,
        );

        assert.equal(
            result.resources.receivedNgoQuantity,
            100,
        );
    },
);


test(
    "traffic disruption should trigger recovery",

    async () => {

        const workload =
            createControlledWorkload([
                "TRAFFIC_DISRUPTION",
                "NONE",
            ]);


        const result =
            await runRecoverySimulation(
                workload,
            );


        assert.equal(result.recovery.successful, 1);

        assert.equal(result.deliveries.delivered, 1);
    },
);


test(
    "multiple disruptions should recover the same donation once",

    async () => {

        const workload =
            createControlledWorkload([
                "VOLUNTEER_DECLINED",
                "ACCEPTANCE_TIMEOUT",
                "VEHICLE_BREAKDOWN",
                "NONE",
            ]);


        const result =
            await runRecoverySimulation(
                workload,
            );


        assert.equal(result.dispatch.assigned, 1);

        assert.equal(result.responses.rejected, 1);

        assert.equal(result.responses.timedOut, 1);

        assert.equal(result.responses.cancelled, 1);

        assert.equal(result.responses.accepted, 1);

        assert.equal(result.recovery.successful, 3);

        assert.equal(
            result.recovery.recoveredDeliveredDonations,
            1,
        );

        assert.equal(
            result.deliveries.deliveredMeals,
            100,
        );

        assert.equal(
            result.resources.receivedNgoQuantity,
            100,
        );
    },
);


test(
    "recovery should stop at configured retry limit",

    async () => {

        const maxAttempts =
            DEFAULT_RECOVERY_CONFIG
                .maxAutomaticRecoveryAttempts;


        const disruptions =
            Array<SimulationDisruption>(
                maxAttempts + 1,
            ).fill(
                "VOLUNTEER_DECLINED",
            );


        const workload =
            createControlledWorkload(
                disruptions,

                maxAttempts + 3,
            );


        const result =
            await runRecoverySimulation(
                workload,
            );


        assert.equal(
            result.recovery.successful,
            maxAttempts,
        );

        assert.equal(
            result.responses.rejected,
            maxAttempts + 1,
        );

        assert.equal(
            result.recovery.skipped,
            1,
        );

        assert.equal(
            result.recovery.manualInterventions,
            1,
        );

        assert.equal(
            result.deliveries.deliveredMeals,
            0,
        );

        assert.equal(
            result.resources.reservedNgoCapacity,
            0,
        );
    },
);


test(
    "recovery should request intervention when volunteers are exhausted",

    async () => {

        const workload =
            createControlledWorkload(
                [
                    "VOLUNTEER_DECLINED",
                ],

                1,
            );


        const result =
            await runRecoverySimulation(
                workload,
            );


        assert.equal(
            result.recovery.attempted,
            1,
        );

        assert.equal(
            result.recovery.noReplacement,
            1,
        );

        assert.equal(
            result.recovery.manualInterventions,
            1,
        );

        assert.equal(
            result.deliveries.delivered,
            0,
        );
    },
);


test(
    "no disruption should produce equivalent delivery outcomes",

    async () => {

        const workload =
            createControlledWorkload([
                "NONE",
            ]);


        const baseline =
            await runBaselineSimulation(workload);


        const recovery =
            await runRecoverySimulation(workload);


        assert.deepEqual(
            baseline.dispatch,
            recovery.dispatch,
        );

        assert.deepEqual(
            baseline.deliveries,
            recovery.deliveries,
        );

        assert.deepEqual(
            baseline.metrics,
            recovery.metrics,
        );

        assert.deepEqual(
            baseline.resources,
            recovery.resources,
        );

        assert.equal(
            recovery.recovery.attempted,
            0,
        );
    },
);


test(
    "recovery simulation should preserve original workload",

    async () => {

        const workload =
            createControlledWorkload([
                "VOLUNTEER_DECLINED",
                "NONE",
            ]);


        const before =
            structuredClone(workload);


        await runRecoverySimulation(
            workload,
        );


        assert.deepEqual(
            workload,
            before,
        );
    },
);


test(
    "recovery simulation should produce reproducible business metrics",

    async () => {

        const workload =
            createControlledWorkload([
                "VOLUNTEER_DECLINED",
                "ACCEPTANCE_TIMEOUT",
                "NONE",
            ]);


        const first =
            await runRecoverySimulation(
                workload,
            );


        const second =
            await runRecoverySimulation(
                workload,
            );


        assert.deepEqual(
            first.recovery,
            second.recovery,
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
    },
);


test(
    "recovery should preserve final resource consistency",

    async () => {

        const workload =
            createControlledWorkload([
                "VOLUNTEER_DECLINED",
                "NGO_UNAVAILABLE",
                "NONE",
            ]);


        const result =
            await runRecoverySimulation(
                workload,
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

            result.deliveries.deliveredMeals,
        );

        assert.equal(
            result.execution.pendingEvents,
            0,
        );
    },
);