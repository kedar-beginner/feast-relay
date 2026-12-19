import test from "node:test";

import assert from "node:assert/strict";

import {
    createAssignedSimulationScenario,
} from "./helpers/simulation-scenario.js";

import {
    assertRescueInvariants,
} from "./helpers/assert-rescue-invariants.js";

import {
    calculateSimulationDeliveryTimeline,
    scheduleSimulationDelivery,
} from "../src/simulation/simulation.delivery.js";

import type {
    SimulationDeliveryResult,
} from "../src/simulation/simulation.delivery.js";


async function createAcceptedScenario() {

    const scenario =
        await createAssignedSimulationScenario();

    const {
        environment,
        assignment,
    } = scenario;


    environment.clock.advanceBy(30000);


    const accepted =
        await environment.assignmentService
            .acceptAssignment(
                assignment.id,

                {
                    expectedVersion:
                        assignment.version,
                },
            );


    return {

        ...scenario,

        accepted,
    };
}


test(
    "delivery requires an accepted assignment",

    async () => {

        const {
            environment,
            assignment,
        } = await createAssignedSimulationScenario();

        assert.throws(
            () =>
                calculateSimulationDeliveryTimeline(
                    environment,

                    assignment,
                ),

            /accepted assignment/,
        );
    },
);


test(
    "delivery timeline should preserve chronological ordering",

    async () => {

        const {
            environment,
            accepted,
        } = await createAcceptedScenario();


        const timeline =
            calculateSimulationDeliveryTimeline(
                environment,

                accepted,
            );


        const arrival =
            Date.parse(timeline.pickupArrivalAt);

        const pickup =
            Date.parse(timeline.pickupCompletedAt);

        const ngoArrival =
            Date.parse(timeline.ngoArrivalAt);

        const delivery =
            Date.parse(timeline.deliveryCompletedAt);


        assert.ok(
            arrival >= environment.clock.now(),
        );

        assert.ok(pickup >= arrival);

        assert.ok(ngoArrival >= pickup);

        assert.ok(delivery >= ngoArrival);
    },
);


test(
    "volunteer should wait until food becomes available",

    async () => {

        const {
            environment,
            accepted,
        } = await createAcceptedScenario();


        const availableAt =
            environment.clock.now() +
            30 * 60000;


        environment.database.transaction(
            (draft) => {

                const donation =
                    draft.donations.get(
                        accepted.donationId,
                    );

                assert.ok(donation);

                draft.donations.set(
                    donation.id,

                    {
                        ...donation,

                        pickupAvailableAt:
                            new Date(
                                availableAt,
                            ).toISOString(),
                    },
                );
            },
        );


        const timeline =
            calculateSimulationDeliveryTimeline(
                environment,

                accepted,
            );


        assert.ok(timeline.waitingMinutes > 0);

        assert.ok(
            Date.parse(timeline.pickupCompletedAt)
                >= availableAt,
        );

        assert.equal(
            Date.parse(timeline.pickupCompletedAt),

            availableAt +
                timeline.pickupHandlingMinutes * 60000,
        );
    },
);


test(
    "successful delivery should execute three lifecycle events",

    async () => {

        const {
            environment,
            accepted,
        } = await createAcceptedScenario();


        const results:
            SimulationDeliveryResult[] = [];


        scheduleSimulationDelivery(
            environment,

            accepted,

            (result) => {
                results.push(result);
            },
        );


        const summary =
            await environment.scheduler.run();


        assert.equal(summary.processedEvents, 3);

        assert.equal(summary.pendingEvents, 0);

        assert.equal(results.length, 1);

        assert.equal(
            results[0]?.outcome,
            "DELIVERED",
        );

        assert.equal(
            results[0]?.assignment.status,
            "DELIVERED",
        );

        assertRescueInvariants(
            environment.database.snapshot(),
        );
    },
);


test(
    "delivery should update assignment and donation statuses",

    async () => {

        const {
            environment,
            accepted,
        } = await createAcceptedScenario();


        scheduleSimulationDelivery(
            environment,

            accepted,

            () => {},
        );


        await environment.scheduler.run();


        const state =
            environment.database.snapshot();


        const assignment =
            state.assignments.get(accepted.id);

        const donation =
            state.donations.get(
                accepted.donationId,
            );


        assert.equal(
            assignment?.status,
            "DELIVERED",
        );

        assert.equal(
            donation?.status,
            "DELIVERED",
        );

        assert.equal(
            assignment?.version,
            accepted.version + 3,
        );
    },
);


test(
    "delivery should transfer NGO reserved capacity into received quantity",

    async () => {

        const {
            environment,
            accepted,
        } = await createAcceptedScenario();


        const before =
            environment.database.snapshot()
                .ngos.get(accepted.ngoId);

        assert.ok(before);


        scheduleSimulationDelivery(
            environment,

            accepted,

            () => {},
        );


        await environment.scheduler.run();


        const after =
            environment.database.snapshot()
                .ngos.get(accepted.ngoId);

        assert.ok(after);


        assert.equal(
            after.reservedCapacity,

            before.reservedCapacity -
                accepted.quantity,
        );

        assert.equal(
            after.receivedQuantity,

            before.receivedQuantity +
                accepted.quantity,
        );

        assertRescueInvariants(
            environment.database.snapshot(),
        );
    },
);


test(
    "delivered volunteer should become available at NGO location",

    async () => {

        const {
            environment,
            accepted,
        } = await createAcceptedScenario();


        scheduleSimulationDelivery(
            environment,

            accepted,

            () => {},
        );


        await environment.scheduler.run();


        const state =
            environment.database.snapshot();


        const volunteer =
            state.volunteers.get(
                accepted.volunteerId,
            );

        const ngo =
            state.ngos.get(
                accepted.ngoId,
            );


        assert.ok(volunteer);

        assert.ok(ngo);


        assert.equal(
            volunteer.status,
            "AVAILABLE",
        );

        assert.equal(
            volunteer.latitude,
            ngo.latitude,
        );

        assert.equal(
            volunteer.longitude,
            ngo.longitude,
        );
    },
);


test(
    "delivery should preserve original decision snapshot",

    async () => {

        const {
            environment,
            accepted,
        } = await createAcceptedScenario();


        const originalDecision =
            structuredClone(accepted.decision);


        scheduleSimulationDelivery(
            environment,

            accepted,

            () => {},
        );


        await environment.scheduler.run();


        const delivered =
            environment.database.snapshot()
                .assignments.get(accepted.id);


        assert.deepEqual(
            delivered?.decision,

            originalDecision,
        );
    },
);


test(
    "delivery should calculate actual performance metrics",

    async () => {

        const {
            environment,
            accepted,
        } = await createAcceptedScenario();


        const timeline =
            calculateSimulationDeliveryTimeline(
                environment,

                accepted,
            );


        scheduleSimulationDelivery(
            environment,

            accepted,

            () => {},
        );


        await environment.scheduler.run();


        const delivered =
            environment.database.snapshot()
                .assignments.get(accepted.id);


        assert.ok(delivered?.performance);


        assert.equal(
            delivered.performance.deliveredAt,

            timeline.deliveryCompletedAt,
        );

        assert.equal(
            delivered.performance.deliveredOnTime,
            true,
        );

        assert.equal(
            delivered.performance.lateByMinutes,
            0,
        );

        assert.ok(
            delivered.performance.actualSlackMinutes > 0,
        );

        assert.ok(
            delivered.performance.actualDurationMinutes > 0,
        );

        assert.ok(
            delivered.performance.absoluteErrorMinutes >= 0,
        );
    },
);


test(
    "cancelled assignment should ignore stale pickup event",

    async () => {

        const {
            environment,
            accepted,
        } = await createAcceptedScenario();


        const results:
            SimulationDeliveryResult[] = [];


        scheduleSimulationDelivery(
            environment,

            accepted,

            (result) => {
                results.push(result);
            },
        );


        await environment.assignmentService
            .cancelAssignment(
                accepted.id,

                {
                    expectedVersion:
                        accepted.version,

                    reasonCode:
                        "COORDINATOR_CANCELLED",
                },
            );


        await environment.scheduler.run();


        assert.equal(results.length, 1);

        assert.equal(
            results[0]?.outcome,
            "STALE_EVENT",
        );


        const state =
            environment.database.snapshot();


        assert.equal(
            state.assignments.get(
                accepted.id,
            )?.status,

            "CANCELLED",
        );

        assert.equal(
            state.ngos.get(
                accepted.ngoId,
            )?.receivedQuantity,

            0,
        );

        assertRescueInvariants(state);
    },
);


test(
    "duplicate delivery schedules should not double count meals",

    async () => {

        const {
            environment,
            accepted,
        } = await createAcceptedScenario();


        const results:
            SimulationDeliveryResult[] = [];


        for (let index = 0; index < 2; index++) {

            scheduleSimulationDelivery(
                environment,

                accepted,

                (result) => {
                    results.push(result);
                },
            );
        }


        await environment.scheduler.run();


        assert.equal(
            results.filter(
                (result) =>
                    result.outcome === "DELIVERED",
            ).length,

            1,
        );

        assert.equal(
            results.filter(
                (result) =>
                    result.outcome === "STALE_EVENT",
            ).length,

            1,
        );


        const state =
            environment.database.snapshot();


        assert.equal(
            state.ngos.get(
                accepted.ngoId,
            )?.receivedQuantity,

            accepted.quantity,
        );

        assertRescueInvariants(state);
    },
);


test(
    "expiration before pickup should release resources",

    async () => {

        const {
            environment,
            accepted,
        } = await createAcceptedScenario();


        environment.database.transaction(
            (draft) => {

                const donation =
                    draft.donations.get(
                        accepted.donationId,
                    );

                assert.ok(donation);


                draft.donations.set(
                    donation.id,

                    {
                        ...donation,

                        deliveryDeadline:
                            new Date(
                                environment.clock.now() +
                                60000,
                            ).toISOString(),
                    },
                );
            },
        );


        const results:
            SimulationDeliveryResult[] = [];


        scheduleSimulationDelivery(
            environment,

            accepted,

            (result) => {
                results.push(result);
            },
        );


        await environment.scheduler.run();


        assert.equal(
            results[0]?.outcome,
            "EXPIRED_BEFORE_PICKUP",
        );


        const state =
            environment.database.snapshot();


        assert.equal(
            state.assignments.get(
                accepted.id,
            )?.status,

            "CANCELLED",
        );

        assert.equal(
            state.donations.get(
                accepted.donationId,
            )?.status,

            "EXPIRED",
        );

        assert.equal(
            state.ngos.get(
                accepted.ngoId,
            )?.reservedCapacity,

            0,
        );

        assertRescueInvariants(state);
    },
);


test(
    "late delivery should record negative deadline slack",

    async () => {

        const {
            environment,
            accepted,
        } = await createAcceptedScenario();


        const timeline =
            calculateSimulationDeliveryTimeline(
                environment,

                accepted,
            );


        const deadline =
            Date.parse(
                timeline.pickupCompletedAt,
            ) + 60000;


        environment.database.transaction(
            (draft) => {

                const donation =
                    draft.donations.get(
                        accepted.donationId,
                    );

                assert.ok(donation);


                draft.donations.set(
                    donation.id,

                    {
                        ...donation,

                        deliveryDeadline:
                            new Date(
                                deadline,
                            ).toISOString(),
                    },
                );
            },
        );


        scheduleSimulationDelivery(
            environment,

            accepted,

            () => {},
        );


        await environment.scheduler.run();


        const delivered =
            environment.database.snapshot()
                .assignments.get(accepted.id);


        assert.ok(delivered?.performance);

        assert.equal(
            delivered.status,
            "DELIVERED",
        );

        assert.equal(
            delivered.performance.deliveredOnTime,
            false,
        );

        assert.ok(
            delivered.performance.lateByMinutes > 0,
        );

        assert.ok(
            delivered.performance.actualSlackMinutes < 0,
        );
    },
);