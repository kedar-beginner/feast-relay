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
    database as applicationDatabase,
} from "../src/database/database.instance.js";


function createEnvironment() {

    const config =
        getSimulationScenario("smoke");

    const workload =
        generateSimulationWorkload(config);

    return createSimulationEnvironment(
        workload,
    );
}


test(
    "simulation should initialize at configured start time",
    () => {

        const environment = createEnvironment();

        assert.equal(
            environment.clock.nowISO(),

            environment.workload.config.startTime,
        );

        assert.equal(
            environment.clock.elapsedMs(),
            0,
        );
    },
);


test(
    "simulation should initialize volunteers and NGOs",
    () => {

        const environment = createEnvironment();

        const state =
            environment.database.snapshot();

        assert.equal(
            state.volunteers.size,

            environment.workload.config.volunteerCount,
        );

        assert.equal(
            state.ngos.size,

            environment.workload.config.ngoCount,
        );
    },
);


test(
    "simulation should not expose future donations",
    () => {

        const environment = createEnvironment();

        const state =
            environment.database.snapshot();

        assert.equal(state.donations.size, 0);

        assert.equal(state.assignments.size, 0);
    },
);


test(
    "new simulation should have no pending events",
    () => {

        const environment = createEnvironment();

        assert.equal(
            environment.scheduler.pendingEvents,
            0,
        );

        assert.equal(
            environment.eventRepository.count(),
            0,
        );
    },
);


test(
    "simulation environments should have independent databases",
    () => {

        const first = createEnvironment();

        const second = createEnvironment();

        first.database.transaction(
            (draft) => {
                draft.volunteers.clear();
            },
        );

        assert.equal(
            first.database.snapshot().volunteers.size,
            0,
        );

        assert.equal(
            second.database.snapshot().volunteers.size,

            second.workload.config.volunteerCount,
        );
    },
);


test(
    "simulation environments should have independent clocks",
    () => {

        const first = createEnvironment();

        const second = createEnvironment();

        first.clock.advanceBy(60000);

        assert.equal(
            first.clock.elapsedMs(),
            60000,
        );

        assert.equal(
            second.clock.elapsedMs(),
            0,
        );
    },
);


test(
    "simulation should not modify application database",
    () => {

        const before =
            applicationDatabase.snapshot();

        const environment = createEnvironment();

        environment.database.transaction(
            (draft) => {
                draft.ngos.clear();

                draft.volunteers.clear();
            },
        );

        assert.deepEqual(
            applicationDatabase.snapshot(),
            before,
        );
    },
);


test(
    "environment creation should preserve original workload",
    () => {

        const workload =
            generateSimulationWorkload(
                getSimulationScenario("smoke"),
            );

        const before = structuredClone(workload);

        const environment =
            createSimulationEnvironment(workload);

        environment.database.transaction(
            (draft) => {
                draft.volunteers.clear();
            },
        );

        assert.deepEqual(workload, before);
    },
);