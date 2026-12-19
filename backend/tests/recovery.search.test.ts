import test from "node:test";

import assert from "node:assert/strict";

import request from "supertest";

import app from "../src/app.js";

import {
    database,
} from "../src/database/database.instance.js";

import {
    createRescueScenario,
    registerVolunteer,
} from "./helpers/rescue-scenario.js";

import {
    searchRecoveryCandidate,
} from "../src/modules/recovery/recovery.search.js";

async function createRejectedScenario() {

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

    return scenario;
}

test(
    "should find a replacement after rejection",
    async () => {

        const scenario = await createRejectedScenario();

        const replacementId = await registerVolunteer();

        const state = database.snapshot();

        for (const id of state.volunteers.keys()) {
            if (
                id !== scenario.volunteerId &&
                id !== replacementId
            ) {
                state.volunteers.delete(id);
            }
        }

        const result = searchRecoveryCandidate(
            state,
            scenario.assignmentId,
            new Date().toISOString(),
        );

        assert.equal(
            result.outcome,
            "REPLACEMENT_FOUND",
        );

        assert.ok(result.replacement);

        assert.equal(
            result.replacement.volunteerId,
            replacementId,
        );

        assert.equal(
            result.replacement.score.tier,
            "PREFERRED",
        );

        assert.equal(
            result.requiresManualIntervention,
            false,
        );
    },
);

test(
    "should not reselect a rejected volunteer",
    async () => {

        const scenario = await createRejectedScenario();

        const state = database.snapshot();

        for (const id of state.volunteers.keys()) {
            if (id !== scenario.volunteerId) {
                state.volunteers.delete(id);
            }
        }

        const result = searchRecoveryCandidate(
            state,
            scenario.assignmentId,
            new Date().toISOString(),
        );

        assert.equal(
            result.outcome,
            "NO_REPLACEMENT_FOUND",
        );

        assert.equal(result.replacement, null);

        assert.equal(
            result.requiresManualIntervention,
            true,
        );
    },
);

test(
    "should skip recovery for active assignment",
    async () => {

        const scenario = await createRescueScenario();

        const result = searchRecoveryCandidate(
            database.snapshot(),
            scenario.assignmentId,
            new Date().toISOString(),
        );

        assert.equal(
            result.outcome,
            "SEARCH_SKIPPED",
        );

        assert.equal(result.replacement, null);
    },
);

test(
    "should reject unknown assignment",
    () => {

        assert.throws(
            () => searchRecoveryCandidate(
                database.snapshot(),
                "unknown-assignment",
                new Date().toISOString(),
            ),
            /Assignment not found/,
        );
    },
);

test(
    "recovery search should not mutate database state",
    async () => {

        const scenario = await createRejectedScenario();

        await registerVolunteer();

        const state = database.snapshot();

        const before = structuredClone(state);

        searchRecoveryCandidate(
            state,
            scenario.assignmentId,
            new Date().toISOString(),
        );

        assert.deepEqual(state, before);
    },
);

test(
    "should skip recovery after delivery deadline",
    async () => {

        const scenario = await createRejectedScenario();

        const state = database.snapshot();

        const donation = state.donations.get(
            scenario.donationId,
        );

        assert.ok(donation);

        const afterDeadline = new Date(
            Date.parse(donation.deliveryDeadline) + 60_000,
        ).toISOString();

        const result = searchRecoveryCandidate(
            state,
            scenario.assignmentId,
            afterDeadline,
        );

        assert.equal(
            result.outcome,
            "SEARCH_SKIPPED",
        );

        assert.equal(result.replacement, null);
    },
);

test(
    "should ignore stale recovery requests",
    async () => {

        const scenario = await createRejectedScenario();

        const state = database.snapshot();

        const original = state.assignments.get(
            scenario.assignmentId,
        );

        assert.ok(original);

        state.assignments.set("newer-assignment", {
            ...original,
            id: "newer-assignment",
            recoveryOfAssignmentId: original.id,
        });

        const result = searchRecoveryCandidate(
            state,
            scenario.assignmentId,
            new Date().toISOString(),
        );

        assert.equal(
            result.outcome,
            "STALE_ASSIGNMENT",
        );

        assert.equal(result.replacement, null);
    },
);