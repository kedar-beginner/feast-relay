import test from "node:test";

import assert from "node:assert/strict";

import request from "supertest";

import app from "../src/app.js";

import {
    database,
} from "../src/database/database.instance.js";

import {
    InMemoryDatabase,
} from "../src/database/in-memory.database.js";

import {
    InMemoryAssignmentRepository,
} from "../src/modules/assignments/assignment.repository.js";

import {
    RecoveryService,
} from "../src/modules/recovery/recovery.service.js";

import {
    executeRecoveryInDraft,
} from "../src/modules/recovery/recovery.execution.js";

import {
    createRescueScenario,
    registerVolunteer,
} from "./helpers/rescue-scenario.js";


async function prepareRecoveryScenario(
    includeReplacement = true,
) {

    const scenario = await createRescueScenario();

    await request(app)
        .patch(
            `/api/v1/assignments/${scenario.assignmentId}/reject`,
        )
        .send({
            expectedVersion: scenario.version,

            reasonCode: "VOLUNTEER_DECLINED",
        })
        .expect(200);

    const replacementId = includeReplacement
        ? await registerVolunteer()
        : undefined;

    const snapshot = database.snapshot();

    const isolatedDatabase = new InMemoryDatabase();

    const donation = snapshot.donations.get(
        scenario.donationId,
    );

    const originalVolunteer = snapshot.volunteers.get(
        scenario.volunteerId,
    );

    const ngo = snapshot.ngos.get(
        scenario.ngoId,
    );

    const assignment = snapshot.assignments.get(
        scenario.assignmentId,
    );

    assert.ok(donation);

    assert.ok(originalVolunteer);

    assert.ok(ngo);

    assert.ok(assignment);

    isolatedDatabase.transaction((draft) => {

        draft.donations.set(
            donation.id,
            donation,
        );

        draft.volunteers.set(
            originalVolunteer.id,
            originalVolunteer,
        );

        draft.ngos.set(
            ngo.id,
            ngo,
        );

        draft.assignments.set(
            assignment.id,
            assignment,
        );

        if (replacementId !== undefined) {

            const replacementVolunteer =
                snapshot.volunteers.get(
                    replacementId,
                );

            assert.ok(replacementVolunteer);

            draft.volunteers.set(
                replacementVolunteer.id,
                replacementVolunteer,
            );
        }
    });

    const repository =
        new InMemoryAssignmentRepository(
            isolatedDatabase,
        );

    const service = new RecoveryService(
        repository,
    );

    return {
        ...scenario,

        replacementId,

        db: isolatedDatabase,

        repository,

        service,
    };
}


test(
    "should recover a rejected assignment",
    async () => {

        const scenario =
            await prepareRecoveryScenario();

        const result =
            await scenario.service.recoverAssignment(
                scenario.assignmentId,
            );

        assert.equal(
            result.outcome,
            "RECOVERED",
        );

        assert.ok(result.replacement);

        assert.equal(
            result.replacement.volunteerId,
            scenario.replacementId,
        );

        assert.equal(
            result.replacement.status,
            "ASSIGNED",
        );

        assert.equal(
            result.requiresManualIntervention,
            false,
        );
    },
);


test(
    "should preserve recovery relationship and system actor",
    async () => {

        const scenario =
            await prepareRecoveryScenario();

        const result =
            await scenario.service.recoverAssignment(
                scenario.assignmentId,
            );

        assert.equal(result.outcome, "RECOVERED");

        assert.ok(result.replacement);

        assert.equal(
            result.replacement.recoveryOfAssignmentId,
            scenario.assignmentId,
        );

        assert.equal(
            result.replacement.history[0]?.actor,
            "SYSTEM",
        );

        assert.equal(
            result.replacement.version,
            1,
        );

        assert.notEqual(
            result.replacement.id,
            scenario.assignmentId,
        );

        const original =
            scenario.db.snapshot().assignments.get(
                scenario.assignmentId,
            );

        assert.equal(original?.status, "REJECTED");
    },
);


test(
    "should reserve donation volunteer and NGO capacity",
    async () => {

        const scenario =
            await prepareRecoveryScenario();

        const before = scenario.db.snapshot();

        const originalNgo = before.ngos.get(
            scenario.ngoId,
        );

        assert.ok(originalNgo);

        const result =
            await scenario.service.recoverAssignment(
                scenario.assignmentId,
            );

        assert.equal(result.outcome, "RECOVERED");

        assert.ok(result.replacement);

        const after = scenario.db.snapshot();

        const donation = after.donations.get(
            scenario.donationId,
        );

        const volunteer = after.volunteers.get(
            result.replacement.volunteerId,
        );

        const ngo = after.ngos.get(
            scenario.ngoId,
        );

        assert.ok(donation);

        assert.ok(volunteer);

        assert.ok(ngo);

        assert.equal(donation.status, "ASSIGNED");

        assert.equal(volunteer.status, "ASSIGNED");

        assert.equal(
            ngo.reservedCapacity,
            originalNgo.reservedCapacity +
                donation.quantity,
        );

        assert.equal(after.assignments.size, 2);
    },
);


test(
    "repeated recovery should return existing replacement",
    async () => {

        const scenario =
            await prepareRecoveryScenario();

        const first =
            await scenario.service.recoverAssignment(
                scenario.assignmentId,
            );

        assert.equal(first.outcome, "RECOVERED");

        assert.ok(first.replacement);

        const afterFirst = scenario.db.snapshot();

        const second =
            await scenario.service.recoverAssignment(
                scenario.assignmentId,
            );

        assert.equal(
            second.outcome,
            "ALREADY_RECOVERED",
        );

        assert.ok(second.replacement);

        assert.equal(
            first.replacement.id,
            second.replacement.id,
        );

        const afterSecond = scenario.db.snapshot();

        assert.deepEqual(afterFirst, afterSecond);
    },
);


test(
    "should skip recovery for active assignment",
    async () => {

        const scenario =
            await prepareRecoveryScenario();

        const recovered =
            await scenario.service.recoverAssignment(
                scenario.assignmentId,
            );

        assert.ok(recovered.replacement);

        const result =
            await scenario.service.recoverAssignment(
                recovered.replacement.id,
            );

        assert.equal(
            result.outcome,
            "SEARCH_SKIPPED",
        );

        assert.equal(result.replacement, null);
    },
);


test(
    "should reject unknown recovery assignment",
    async () => {

        const scenario =
            await prepareRecoveryScenario();

        await assert.rejects(
            scenario.service.recoverAssignment(
                "unknown-assignment",
            ),

            /Assignment not found/,
        );
    },
);


test(
    "should skip recovery after deadline",
    async () => {

        const scenario =
            await prepareRecoveryScenario();

        const donation =
            scenario.db.snapshot().donations.get(
                scenario.donationId,
            );

        assert.ok(donation);

        const expiredTime = new Date(
            Date.parse(donation.deliveryDeadline)
                + 60_000,
        ).toISOString();

        const service = new RecoveryService(
            scenario.repository,

            () => expiredTime,
        );

        const before = scenario.db.snapshot();

        const result = await service.recoverAssignment(
            scenario.assignmentId,
        );

        assert.equal(
            result.outcome,
            "SEARCH_SKIPPED",
        );

        assert.equal(result.replacement, null);

        assert.deepEqual(
            scenario.db.snapshot(),
            before,
        );
    },
);


test(
    "should request manual intervention without replacement",
    async () => {

        const scenario =
            await prepareRecoveryScenario(false);

        const before = scenario.db.snapshot();

        const result =
            await scenario.service.recoverAssignment(
                scenario.assignmentId,
            );

        assert.equal(
            result.outcome,
            "NO_REPLACEMENT_FOUND",
        );

        assert.equal(
            result.requiresManualIntervention,
            true,
        );

        assert.equal(result.replacement, null);

        assert.deepEqual(
            scenario.db.snapshot(),
            before,
        );
    },
);


test(
    "multiple recovery requests should create one replacement",
    async () => {

        const scenario =
            await prepareRecoveryScenario();

        const requests = Array.from(
            { length: 20 },

            () => scenario.service.recoverAssignment(
                scenario.assignmentId,
            ),
        );

        const results = await Promise.all(requests);

        const recovered = results.filter(
            (result) => result.outcome === "RECOVERED",
        );

        const replayed = results.filter(
            (result) =>
                result.outcome === "ALREADY_RECOVERED",
        );

        assert.equal(recovered.length, 1);

        assert.equal(replayed.length, 19);

        const replacementIds = new Set(
            results.map(
                (result) => result.replacement?.id,
            ),
        );

        assert.equal(replacementIds.size, 1);

        const state = scenario.db.snapshot();

        assert.equal(state.assignments.size, 2);

        const donation = state.donations.get(
            scenario.donationId,
        );

        const ngo = state.ngos.get(
            scenario.ngoId,
        );

        assert.ok(donation);

        assert.ok(ngo);

        assert.equal(
            ngo.reservedCapacity,
            donation.quantity,
        );
    },
);


test(
    "should rollback recovery when transaction fails",
    async () => {

        const scenario =
            await prepareRecoveryScenario();

        const before = scenario.db.snapshot();

        const revisionBefore =
            scenario.db.currentRevision;

        assert.throws(
            () => {

                scenario.db.transaction((draft) => {

                    const result = executeRecoveryInDraft(
                        draft,
                        scenario.assignmentId,
                        new Date().toISOString(),
                    );

                    assert.equal(
                        result.outcome,
                        "RECOVERED",
                    );

                    throw new Error(
                        "Simulated transaction failure",
                    );
                });
            },

            /Simulated transaction failure/,
        );

        const after = scenario.db.snapshot();

        assert.deepEqual(after, before);

        assert.equal(
            scenario.db.currentRevision,
            revisionBefore,
        );
    },
);