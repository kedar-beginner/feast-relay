import test from "node:test";

import assert from "node:assert/strict";

import {
    RecoveryTrigger,
} from "../src/modules/recovery/recovery.trigger.js";

import {
    AssignmentService,
} from "../src/modules/assignments/assignment.service.js";

import {
    InMemoryAssignmentRepository,
} from "../src/modules/assignments/assignment.repository.js";

import {
    RecoveryService,
} from "../src/modules/recovery/recovery.service.js";

import {
    database,
} from "../src/database/database.instance.js";

import {
    createRescueScenario,
    registerVolunteer,
} from "./helpers/rescue-scenario.js";


test(
    "recovery trigger should handle executor failure",
    async (t) => {

        t.mock.method(console, "error", () => {});

        const trigger = new RecoveryTrigger({

            async recoverAssignment() {
                throw new Error(
                    "Simulated database failure",
                );
            },
        });

        const result = await trigger.trigger(
            "assignment-1",
        );

        assert.equal(
            result.outcome,
            "RECOVERY_FAILED",
        );

        assert.equal(
            result.originalAssignmentId,
            "assignment-1",
        );

        assert.equal(
            result.requiresManualIntervention,
            true,
        );

        assert.equal(result.replacement, null);
    },
);


test(
    "recovery failure should preserve committed rejection",
    async (t) => {

        t.mock.method(console, "error", () => {});

        const scenario = await createRescueScenario();

        const repository =
            new InMemoryAssignmentRepository(
                database,
            );

        const trigger = new RecoveryTrigger({

            async recoverAssignment() {
                throw new Error(
                    "Recovery execution failed",
                );
            },
        });

        const service = new AssignmentService(
            repository,
            () => new Date().toISOString(),
            trigger,
        );

        const result = await service.rejectAssignment(
            scenario.assignmentId,

            {
                expectedVersion: scenario.version,

                reasonCode: "VOLUNTEER_DECLINED",
            },
        );

        assert.equal(result.status, "REJECTED");

        assert.equal(
            result.recovery?.outcome,
            "RECOVERY_FAILED",
        );

        const state = database.snapshot();

        const assignment = state.assignments.get(
            scenario.assignmentId,
        );

        const donation = state.donations.get(
            scenario.donationId,
        );

        const volunteer = state.volunteers.get(
            scenario.volunteerId,
        );

        const ngo = state.ngos.get(
            scenario.ngoId,
        );

        assert.equal(
            assignment?.status,
            "REJECTED",
        );

        assert.equal(
            donation?.status,
            "AVAILABLE",
        );

        assert.equal(
            volunteer?.status,
            "AVAILABLE",
        );

        assert.equal(
            ngo?.reservedCapacity,
            0,
        );

        assert.equal(
            assignment &&
                "recovery" in assignment,
            false,
        );
    },
);


test(
    "disabled recovery should preserve previous behaviour",
    async () => {

        const scenario = await createRescueScenario();

        const repository =
            new InMemoryAssignmentRepository(
                database,
            );

        const service = new AssignmentService(
            repository,
        );

        const result = await service.rejectAssignment(
            scenario.assignmentId,

            {
                expectedVersion: scenario.version,

                reasonCode: "VOLUNTEER_DECLINED",
            },
        );

        assert.equal(result.status, "REJECTED");

        assert.equal(result.recovery, undefined);
    },
);


test(
    "invalid rejection should never trigger recovery",
    async () => {

        const scenario = await createRescueScenario();

        const repository =
            new InMemoryAssignmentRepository(
                database,
            );

        let triggerCalls = 0;

        const trigger = {

            async trigger() {

                triggerCalls++;

                throw new Error(
                    "Trigger should not run",
                );
            },
        };

        const service = new AssignmentService(
            repository,
            () => new Date().toISOString(),
            trigger,
        );

        await assert.rejects(
            service.rejectAssignment(
                scenario.assignmentId,

                {
                    expectedVersion:
                        scenario.version + 10,

                    reasonCode: "VOLUNTEER_DECLINED",
                },
            ),
        );

        assert.equal(triggerCalls, 0);

        const assignment =
            database.snapshot().assignments.get(
                scenario.assignmentId,
            );

        assert.equal(
            assignment?.status,
            "ASSIGNED",
        );
    },
);


test(
    "enabled recovery should automatically assign a replacement",
    async () => {

        const scenario = await createRescueScenario();

        await registerVolunteer();

        const repository =
            new InMemoryAssignmentRepository(
                database,
            );

        const recoveryService =
            new RecoveryService(repository);

        const trigger =
            new RecoveryTrigger(recoveryService);

        const service = new AssignmentService(
            repository,
            () => new Date().toISOString(),
            trigger,
        );

        const result = await service.rejectAssignment(
            scenario.assignmentId,

            {
                expectedVersion: scenario.version,

                reasonCode: "VOLUNTEER_DECLINED",
            },
        );

        assert.equal(result.status, "REJECTED");

        assert.equal(
            result.recovery?.outcome,
            "RECOVERED",
        );

        assert.ok(result.recovery?.replacement);

        assert.notEqual(
            result.recovery.replacement.volunteerId,
            scenario.volunteerId,
        );

        assert.equal(
            result.recovery.replacement
                .recoveryOfAssignmentId,
            scenario.assignmentId,
        );

        const state = database.snapshot();

        assert.equal(
            state.donations.get(
                scenario.donationId,
            )?.status,
            "ASSIGNED",
        );
    },
);