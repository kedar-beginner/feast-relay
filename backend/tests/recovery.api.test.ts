import test from "node:test";

import assert from "node:assert/strict";

import { randomUUID } from "node:crypto";

import request from "supertest";

import app from "../src/app.js";

import {
    database,
} from "../src/database/database.instance.js";

import {
    createRescueScenario,
    registerVolunteer,
} from "./helpers/rescue-scenario.js";


async function prepareRejectedAssignment() {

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
    "POST recover should reject invalid assignment ID",
    async () => {

        const response = await request(app)
            .post(
                "/api/v1/assignments/invalid-id/recover",
            )
            .send({})
            .expect(400);

        assert.equal(
            response.body.success,
            false,
        );
    },
);


test(
    "POST recover should reject unknown assignment",
    async () => {

        const response = await request(app)
            .post(
                `/api/v1/assignments/${randomUUID()}/recover`,
            )
            .send({})
            .expect(404);

        assert.equal(
            response.body.success,
            false,
        );
    },
);


test(
    "POST recover should reject client supplied volunteer",
    async () => {

        const scenario = await createRescueScenario();

        await request(app)
            .post(
                `/api/v1/assignments/${scenario.assignmentId}/recover`,
            )
            .send({
                volunteerId: randomUUID(),
            })
            .expect(400);
    },
);


test(
    "POST recover should reject manipulated recovery attempts",
    async () => {

        const scenario = await createRescueScenario();

        await request(app)
            .post(
                `/api/v1/assignments/${scenario.assignmentId}/recover`,
            )
            .send({
                recoveryAttempts: 0,

                force: true,
            })
            .expect(400);
    },
);


test(
    "POST recover should reject unexpected query parameters",
    async () => {

        const scenario = await createRescueScenario();

        await request(app)
            .post(
                `/api/v1/assignments/${scenario.assignmentId}/recover`,
            )
            .query({
                force: "true",
            })
            .send({})
            .expect(400);
    },
);


test(
    "POST recover should skip an active assignment",
    async () => {

        const scenario = await createRescueScenario();

        const response = await request(app)
            .post(
                `/api/v1/assignments/${scenario.assignmentId}/recover`,
            )
            .send({})
            .expect(200);

        assert.equal(
            response.body.success,
            true,
        );

        assert.equal(
            response.body.data.outcome,
            "SEARCH_SKIPPED",
        );

        assert.equal(
            response.body.data.replacement,
            null,
        );
    },
);


test(
    "POST recover should create a replacement assignment",
    async () => {

        const scenario =
            await prepareRejectedAssignment();

        await registerVolunteer();

        const response = await request(app)
            .post(
                `/api/v1/assignments/${scenario.assignmentId}/recover`,
            )
            .send({})
            .expect(201);

        const result = response.body.data;

        assert.equal(response.body.success, true);

        assert.equal(
            result.outcome,
            "RECOVERED",
        );

        assert.equal(
            result.originalAssignmentId,
            scenario.assignmentId,
        );

        assert.equal(
            result.replacement.recoveryOfAssignmentId,
            scenario.assignmentId,
        );

        assert.equal(
            result.replacement.donationId,
            scenario.donationId,
        );

        assert.notEqual(
            result.replacement.volunteerId,
            scenario.volunteerId,
        );

        assert.equal(
            result.replacement.status,
            "ASSIGNED",
        );

        assert.equal(
            result.replacement.history[0].actor,
            "SYSTEM",
        );

        assert.equal(
            result.requiresManualIntervention,
            false,
        );
    },
);


test(
    "POST recover should return existing replacement on retry",
    async () => {

        const scenario =
            await prepareRejectedAssignment();

        await registerVolunteer();

        const endpoint =
            `/api/v1/assignments/${scenario.assignmentId}/recover`;

        const first = await request(app)
            .post(endpoint)
            .send({})
            .expect(201);

        const afterFirst = database.snapshot();

        const second = await request(app)
            .post(endpoint)
            .send({})
            .expect(200);

        assert.equal(
            second.body.data.outcome,
            "ALREADY_RECOVERED",
        );

        assert.equal(
            first.body.data.replacement.id,
            second.body.data.replacement.id,
        );

        assert.deepEqual(
            database.snapshot(),
            afterFirst,
        );
    },
);


test(
    "replacement should be retrievable through assignment API",
    async () => {

        const scenario =
            await prepareRejectedAssignment();

        await registerVolunteer();

        const recovery = await request(app)
            .post(
                `/api/v1/assignments/${scenario.assignmentId}/recover`,
            )
            .send({})
            .expect(201);

        const replacement =
            recovery.body.data.replacement;

        const response = await request(app)
            .get(
                `/api/v1/assignments/${replacement.id}`,
            )
            .expect(200);

        assert.equal(
            response.body.data.id,
            replacement.id,
        );

        assert.equal(
            response.body.data.recoveryOfAssignmentId,
            scenario.assignmentId,
        );

        assert.equal(
            response.body.data.status,
            "ASSIGNED",
        );
    },
);


test(
    "multiple HTTP recovery requests should create one replacement",
    async () => {

        const scenario =
            await prepareRejectedAssignment();

        await registerVolunteer();

        const endpoint =
            `/api/v1/assignments/${scenario.assignmentId}/recover`;

        const responses = await Promise.all(
            Array.from(
                { length: 20 },

                () => request(app)
                    .post(endpoint)
                    .send({}),
            ),
        );

        const created = responses.filter(
            (response) => response.status === 201,
        );

        const replayed = responses.filter(
            (response) =>
                response.status === 200 &&
                response.body.data.outcome ===
                    "ALREADY_RECOVERED",
        );

        assert.equal(created.length, 1);

        assert.equal(replayed.length, 19);

        const replacementIds = new Set(
            responses.map(
                (response) =>
                    response.body.data.replacement.id,
            ),
        );

        assert.equal(replacementIds.size, 1);

        const state = database.snapshot();

        const replacements = Array.from(
            state.assignments.values(),
        ).filter(
            (assignment) =>
                assignment.recoveryOfAssignmentId ===
                scenario.assignmentId,
        );

        assert.equal(replacements.length, 1);
    },
);