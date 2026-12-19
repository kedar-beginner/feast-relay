import test from "node:test";

import assert from "node:assert/strict";

import {
    scheduleVolunteerResponse,
} from "../src/simulation/simulation.response.js";

import type {
    SimulationResponseResult,
} from "../src/simulation/simulation.response.js";

import {
    createAssignedSimulationScenario,
} from "./helpers/simulation-scenario.js";

import {
    assertRescueInvariants,
} from "./helpers/assert-rescue-invariants.js";


test(
    "volunteer should accept an assignment without disruption",

    async () => {

        const {
            environment,
            assignment,
        } = await createAssignedSimulationScenario();


        const results: SimulationResponseResult[] = [];


        scheduleVolunteerResponse(
            environment,

            assignment,

            1,

            (result) => {
                results.push(result);
            },
        );


        await environment.scheduler.run();


        assert.equal(results.length, 1);

        assert.equal(
            results[0]?.outcome,
            "ACCEPTED",
        );

        assert.equal(
            results[0]?.assignment.status,
            "ACCEPTED",
        );


        const state =
            environment.database.snapshot();


        assert.equal(
            state.assignments.get(
                assignment.id,
            )?.status,

            "ACCEPTED",
        );

        assertRescueInvariants(state);
    },
);


test(
    "response should execute after configured delay",

    async () => {

        const {
            environment,
            assignment,
        } = await createAssignedSimulationScenario({

            responseDelaySeconds: 45,
        });


        const start = environment.clock.now();


        scheduleVolunteerResponse(
            environment,

            assignment,

            1,

            () => {},
        );


        await environment.scheduler.run();


        assert.equal(
            environment.clock.now() - start,
            45000,
        );
    },
);


test(
    "volunteer rejection should release all reserved resources",

    async () => {

        const {
            environment,
            assignment,
        } = await createAssignedSimulationScenario({

            disruption: "VOLUNTEER_DECLINED",
        });


        const results: SimulationResponseResult[] = [];


        scheduleVolunteerResponse(
            environment,

            assignment,

            1,

            (result) => {
                results.push(result);
            },
        );


        await environment.scheduler.run();


        assert.equal(
            results[0]?.outcome,
            "REJECTED",
        );


        const state =
            environment.database.snapshot();


        assert.equal(
            state.assignments.get(
                assignment.id,
            )?.status,

            "REJECTED",
        );

        assert.equal(
            state.donations.get(
                assignment.donationId,
            )?.status,

            "AVAILABLE",
        );

        assert.equal(
            state.volunteers.get(
                assignment.volunteerId,
            )?.status,

            "AVAILABLE",
        );

        assert.equal(
            state.ngos.get(
                assignment.ngoId,
            )?.reservedCapacity,

            0,
        );

        assert.equal(state.assignments.size, 1);

        assertRescueInvariants(state);
    },
);


test(
    "acceptance timeout should execute at acceptance deadline",

    async () => {

        const {
            environment,
            assignment,
        } = await createAssignedSimulationScenario({

            disruption: "ACCEPTANCE_TIMEOUT",
        });


        const results: SimulationResponseResult[] = [];


        scheduleVolunteerResponse(
            environment,

            assignment,

            1,

            (result) => {
                results.push(result);
            },
        );


        await environment.scheduler.run();


        assert.equal(
            environment.clock.now(),

            Date.parse(
                assignment.acceptanceDeadline,
            ),
        );

        assert.equal(
            results[0]?.outcome,
            "TIMED_OUT",
        );


        const state =
            environment.database.snapshot();


        assert.equal(
            state.volunteers.get(
                assignment.volunteerId,
            )?.status,

            "OFFLINE",
        );

        assert.equal(
            state.ngos.get(
                assignment.ngoId,
            )?.reservedCapacity,

            0,
        );

        assert.equal(
            state.donations.get(
                assignment.donationId,
            )?.status,

            "AVAILABLE",
        );

        assertRescueInvariants(state);
    },
);


test(
    "late acceptance should become an acceptance timeout",

    async () => {

        const {
            environment,
            assignment,
        } = await createAssignedSimulationScenario({

            disruption: "NONE",

            responseDelaySeconds: 360,
        });


        const results: SimulationResponseResult[] = [];


        scheduleVolunteerResponse(
            environment,

            assignment,

            1,

            (result) => {
                results.push(result);
            },
        );


        await environment.scheduler.run();


        assert.equal(
            results[0]?.scheduledDisruption,
            "NONE",
        );

        assert.equal(
            results[0]?.outcome,
            "TIMED_OUT",
        );

        assert.equal(
            environment.clock.now(),

            Date.parse(
                assignment.acceptanceDeadline,
            ),
        );
    },
);


test(
    "vehicle breakdown should cancel assignment and mark volunteer offline",

    async () => {

        const {
            environment,
            assignment,
        } = await createAssignedSimulationScenario({

            disruption: "VEHICLE_BREAKDOWN",
        });


        scheduleVolunteerResponse(
            environment,

            assignment,

            1,

            () => {},
        );


        await environment.scheduler.run();


        const state =
            environment.database.snapshot();


        const updated =
            state.assignments.get(assignment.id);


        assert.equal(
            updated?.status,
            "CANCELLED",
        );

        assert.equal(
            updated?.history.at(-1)?.reasonCode,

            "VEHICLE_BREAKDOWN",
        );

        assert.equal(
            state.volunteers.get(
                assignment.volunteerId,
            )?.status,

            "OFFLINE",
        );

        assertRescueInvariants(state);
    },
);


test(
    "NGO unavailability should cancel assignment and release capacity",

    async () => {

        const {
            environment,
            assignment,
        } = await createAssignedSimulationScenario({

            disruption: "NGO_UNAVAILABLE",
        });


        scheduleVolunteerResponse(
            environment,

            assignment,

            1,

            () => {},
        );


        await environment.scheduler.run();


        const state =
            environment.database.snapshot();


        const updated =
            state.assignments.get(assignment.id);


        assert.equal(
            updated?.status,
            "CANCELLED",
        );

        assert.equal(
            updated?.history.at(-1)?.reasonCode,
            "NGO_UNAVAILABLE",
        );

        assert.equal(
            state.ngos.get(
                assignment.ngoId,
            )?.reservedCapacity,

            0,
        );

        assert.equal(
            state.volunteers.get(
                assignment.volunteerId,
            )?.status,

            "AVAILABLE",
        );

        assertRescueInvariants(state);
    },
);


test(
    "traffic disruption should preserve cancellation reason",

    async () => {

        const {
            environment,
            assignment,
        } = await createAssignedSimulationScenario({

            disruption: "TRAFFIC_DISRUPTION",
        });


        scheduleVolunteerResponse(
            environment,

            assignment,

            1,

            () => {},
        );


        await environment.scheduler.run();


        const state =
            environment.database.snapshot();


        const updated =
            state.assignments.get(assignment.id);


        assert.equal(
            updated?.status,
            "CANCELLED",
        );

        assert.equal(
            updated?.history.at(-1)?.reasonCode,
            "TRAFFIC_DISRUPTION",
        );

        assertRescueInvariants(state);
    },
);


test(
    "obsolete response should be ignored after cancellation",

    async () => {

        const {
            environment,
            assignment,
        } = await createAssignedSimulationScenario({

            disruption: "NONE",

            responseDelaySeconds: 60,
        });


        const results: SimulationResponseResult[] = [];


        scheduleVolunteerResponse(
            environment,

            assignment,

            1,

            (result) => {
                results.push(result);
            },
        );


        environment.scheduler.scheduleAfter(
            10000,

            "VOLUNTEER_DISRUPTION",

            async () => {

                await environment.assignmentService
                    .cancelAssignment(
                        assignment.id,

                        {
                            expectedVersion:
                                assignment.version,

                            reasonCode:
                                "COORDINATOR_CANCELLED",
                        },
                    );
            },
        );


        await environment.scheduler.run();


        assert.equal(
            results[0]?.outcome,
            "STALE_EVENT",
        );


        const state =
            environment.database.snapshot();


        assert.equal(
            state.assignments.get(
                assignment.id,
            )?.status,

            "CANCELLED",
        );

        assertRescueInvariants(state);
    },
);


test(
    "baseline should not automatically recover rejected assignments",

    async () => {

        const {
            environment,
            assignment,
        } = await createAssignedSimulationScenario({

            disruption: "VOLUNTEER_DECLINED",

            volunteerCount: 5,
        });


        scheduleVolunteerResponse(
            environment,

            assignment,

            1,

            () => {},
        );


        await environment.scheduler.run();


        const state =
            environment.database.snapshot();


        assert.equal(
            state.assignments.size,
            1,
        );

        assert.equal(
            state.donations.get(
                assignment.donationId,
            )?.status,

            "AVAILABLE",
        );

        assert.equal(
            environment.eventRepository.count(),
            0,
        );

        assertRescueInvariants(state);
    },
);


test(
    "duplicate volunteer response events should produce one transition",

    async () => {

        const {
            environment,
            assignment,
        } = await createAssignedSimulationScenario();


        const results: SimulationResponseResult[] = [];


        for (let index = 0; index < 2; index++) {

            scheduleVolunteerResponse(
                environment,

                assignment,

                1,

                (result) => {
                    results.push(result);
                },
            );
        }


        await environment.scheduler.run();


        assert.equal(results.length, 2);

        assert.equal(
            results[0]?.outcome,
            "ACCEPTED",
        );

        assert.equal(
            results[1]?.outcome,
            "STALE_EVENT",
        );


        const state =
            environment.database.snapshot();


        assert.equal(
            state.assignments.get(
                assignment.id,
            )?.version,

            assignment.version + 1,
        );

        assertRescueInvariants(state);
    },
);