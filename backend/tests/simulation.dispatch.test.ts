import test from "node:test";

import assert from "node:assert/strict";

import {
    createSimulationEnvironment,
} from "../src/simulation/simulation.environment.js";

import {
    generateSimulationWorkload,
} from "../src/simulation/simulation.workload.js";

import {
    getSimulationScenario,
} from "../src/simulation/simulation.scenarios.js";

import {
    registerSimulationDonation,
    dispatchSimulationDonation,
    scheduleDonationArrivals,
} from "../src/simulation/simulation.dispatch.js";

import type {
    SimulationDispatchResult,
} from "../src/simulation/simulation.dispatch.js";

import {
    assertRescueInvariants,
} from "./helpers/assert-rescue-invariants.js";


function createControlledEnvironment(
    donationCount = 1,
) {

    const config =
        getSimulationScenario("smoke");

    config.donationCount = donationCount;

    config.volunteerCount = 1;

    config.ngoCount = 1;

    config.donationQuantity = {
        min: 100,
        max: 100,
    };

    config.volunteerCapacity = {
        min: 200,
        max: 200,
    };

    config.ngoCapacity = {
        min: 500,
        max: 500,
    };

    config.deliveryWindowMinutes = {
        min: 120,
        max: 120,
    };

    config.geography.radiusKm = 0.5;

    const workload =
        generateSimulationWorkload(config);

    const controlledWorkload = {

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

    return createSimulationEnvironment(
        controlledWorkload,
    );
}


test(
    "donation should be registered at its scheduled arrival time",
    () => {

        const environment =
            createControlledEnvironment();

        const donation =
            environment.workload.entities.donations[0]!;

        environment.clock.advanceTo(
            Date.parse(donation.createdAt),
        );

        registerSimulationDonation(
            environment,

            donation,
        );

        const stored =
            environment.database.snapshot()
                .donations.get(donation.id);

        assert.deepEqual(stored, donation);
    },
);


test(
    "donation should reject incorrect arrival time",
    () => {

        const environment =
            createControlledEnvironment();

        const donation =
            environment.workload.entities.donations[0]!;

        environment.clock.advanceTo(
            Date.parse(donation.createdAt) + 1,
        );

        assert.throws(
            () =>
                registerSimulationDonation(
                    environment,

                    donation,
                ),

            /arrival time does not match/,
        );
    },
);


test(
    "duplicate donation registration should fail",
    () => {

        const environment =
            createControlledEnvironment();

        const donation =
            environment.workload.entities.donations[0]!;

        environment.clock.advanceTo(
            Date.parse(donation.createdAt),
        );

        registerSimulationDonation(
            environment,

            donation,
        );

        assert.throws(
            () =>
                registerSimulationDonation(
                    environment,

                    donation,
                ),

            /Duplicate simulation donation/,
        );
    },
);


test(
    "dispatch should create a real assignment",
    async () => {

        const environment =
            createControlledEnvironment();

        const donation =
            environment.workload.entities.donations[0]!;

        environment.clock.advanceTo(
            Date.parse(donation.createdAt),
        );

        registerSimulationDonation(
            environment,

            donation,
        );

        const result =
            await dispatchSimulationDonation(
                environment,

                donation.id,
            );

        assert.equal(
            result.outcome,
            "ASSIGNED",
        );

        assert.ok(result.assignment);

        assert.equal(
            result.assignment.donationId,
            donation.id,
        );

        assert.equal(
            result.assignment.status,
            "ASSIGNED",
        );

        assert.equal(
            result.assignment.createdAt,

            environment.clock.nowISO(),
        );

        assert.equal(
            result.assignment.quantity,
            100,
        );

        assertRescueInvariants(
            environment.database.snapshot(),
        );
    },
);


test(
    "dispatch should reserve all required resources",
    async () => {

        const environment =
            createControlledEnvironment();

        const donation =
            environment.workload.entities.donations[0]!;

        environment.clock.advanceTo(
            Date.parse(donation.createdAt),
        );

        registerSimulationDonation(
            environment,

            donation,
        );

        const result =
            await dispatchSimulationDonation(
                environment,

                donation.id,
            );

        assert.ok(result.assignment);

        const state =
            environment.database.snapshot();

        assert.equal(
            state.donations.get(
                donation.id,
            )?.status,

            "ASSIGNED",
        );

        assert.equal(
            state.volunteers.get(
                result.assignment.volunteerId,
            )?.status,

            "ASSIGNED",
        );

        assert.equal(
            state.ngos.get(
                result.assignment.ngoId,
            )?.reservedCapacity,

            donation.quantity,
        );

        assert.equal(state.assignments.size, 1);
    },
);


test(
    "dispatch should not assign a donation twice",
    async () => {

        const environment =
            createControlledEnvironment();

        const donation =
            environment.workload.entities.donations[0]!;

        environment.clock.advanceTo(
            Date.parse(donation.createdAt),
        );

        registerSimulationDonation(
            environment,

            donation,
        );

        await dispatchSimulationDonation(
            environment,

            donation.id,
        );

        await assert.rejects(
            dispatchSimulationDonation(
                environment,

                donation.id,
            ),

            /not available for dispatch/,
        );

        assert.equal(
            environment.database.snapshot()
                .assignments.size,

            1,
        );
    },
);


test(
    "dispatch should return no match without volunteers",
    async () => {

        const environment =
            createControlledEnvironment();

        environment.database.transaction(
            (draft) => {
                draft.volunteers.clear();
            },
        );

        const donation =
            environment.workload.entities.donations[0]!;

        environment.clock.advanceTo(
            Date.parse(donation.createdAt),
        );

        registerSimulationDonation(
            environment,

            donation,
        );

        const result =
            await dispatchSimulationDonation(
                environment,

                donation.id,
            );

        assert.equal(result.outcome, "NO_MATCH");

        assert.equal(result.assignment, null);

        assert.equal(
            environment.database.snapshot()
                .assignments.size,

            0,
        );
    },
);


test(
    "dispatch should return no match without NGOs",
    async () => {

        const environment =
            createControlledEnvironment();

        environment.database.transaction(
            (draft) => {
                draft.ngos.clear();
            },
        );

        const donation =
            environment.workload.entities.donations[0]!;

        environment.clock.advanceTo(
            Date.parse(donation.createdAt),
        );

        registerSimulationDonation(
            environment,

            donation,
        );

        const result =
            await dispatchSimulationDonation(
                environment,

                donation.id,
            );

        assert.equal(result.outcome, "NO_MATCH");

        assert.equal(result.assignment, null);
    },
);


test(
    "scheduler should activate donations chronologically",
    async () => {

        const environment =
            createControlledEnvironment(10);

        const results: SimulationDispatchResult[] = [];

        scheduleDonationArrivals(
            environment,

            (result) => {
                results.push(result);
            },
        );

        assert.equal(
            environment.scheduler.pendingEvents,
            10,
        );

        assert.equal(
            environment.database.snapshot()
                .donations.size,
            0,
        );

        const summary =
            await environment.scheduler.run();

        assert.equal(
            summary.processedEvents,
            20,
        );

        assert.equal(
            summary.pendingEvents,
            0,
        );

        assert.equal(results.length, 10);

        const expectedOrder =
            environment.workload.entities.donations.map(
                (donation) => donation.id,
            );

        assert.deepEqual(
            results.map(
                (result) => result.donationId,
            ),

            expectedOrder,
        );

        assertRescueInvariants(
            environment.database.snapshot(),
        );
    },
);


test(
    "one unavailable volunteer should not be double booked",
    async () => {

        const environment =
            createControlledEnvironment(5);

        const results: SimulationDispatchResult[] = [];

        scheduleDonationArrivals(
            environment,

            (result) => {
                results.push(result);
            },
        );

        await environment.scheduler.run();

        const assigned = results.filter(
            (result) => result.outcome === "ASSIGNED",
        );

        const unmatched = results.filter(
            (result) => result.outcome === "NO_MATCH",
        );

        assert.equal(assigned.length, 1);

        assert.equal(unmatched.length, 4);

        assertRescueInvariants(
            environment.database.snapshot(),
        );
    },
);