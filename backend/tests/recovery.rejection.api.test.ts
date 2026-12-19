import test from "node:test";

import assert from "node:assert/strict";

import request from "supertest";


process.env.AUTO_RECOVERY_ON_REJECTION = "true";


const { default: app } = await import(
    "../src/app.js"
);

const { database } = await import(
    "../src/database/database.instance.js"
);

const {
    createRescueScenario,
    registerVolunteer,
} = await import(
    "./helpers/rescue-scenario.js"
);


test(
    "HTTP rejection should automatically create replacement",
    async () => {

        const scenario = await createRescueScenario();

        await registerVolunteer();

        const response = await request(app)
            .patch(
                `/api/v1/assignments/${scenario.assignmentId}/reject`,
            )
            .send({
                expectedVersion: scenario.version,

                reasonCode: "VOLUNTEER_DECLINED",
            })
            .expect(200);

        const assignment = response.body.data;

        assert.equal(
            assignment.status,
            "REJECTED",
        );

        assert.equal(
            assignment.recovery.outcome,
            "RECOVERED",
        );

        const replacement =
            assignment.recovery.replacement;

        assert.equal(
            replacement.status,
            "ASSIGNED",
        );

        assert.equal(
            replacement.recoveryOfAssignmentId,
            scenario.assignmentId,
        );

        assert.notEqual(
            replacement.volunteerId,
            scenario.volunteerId,
        );

        assert.equal(
            replacement.history[0].actor,
            "SYSTEM",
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


test(
    "manual recovery after automatic recovery should be idempotent",
    async () => {

        const scenario = await createRescueScenario();

        await registerVolunteer();

        const rejection = await request(app)
            .patch(
                `/api/v1/assignments/${scenario.assignmentId}/reject`,
            )
            .send({
                expectedVersion: scenario.version,

                reasonCode: "VOLUNTEER_DECLINED",
            })
            .expect(200);

        const automaticReplacement =
            rejection.body.data.recovery.replacement;

        assert.ok(automaticReplacement);

        const before = database.snapshot();

        const manualRecovery = await request(app)
            .post(
                `/api/v1/assignments/${scenario.assignmentId}/recover`,
            )
            .send({})
            .expect(200);

        assert.equal(
            manualRecovery.body.data.outcome,
            "ALREADY_RECOVERED",
        );

        assert.equal(
            manualRecovery.body.data.replacement.id,
            automaticReplacement.id,
        );

        assert.deepEqual(
            database.snapshot(),
            before,
        );
    },
);


test(
    "repeated rejection should not create duplicate replacement",
    async () => {

        const scenario = await createRescueScenario();

        await registerVolunteer();

        const endpoint =
            `/api/v1/assignments/${scenario.assignmentId}/reject`;

        const payload = {
            expectedVersion: scenario.version,

            reasonCode: "VOLUNTEER_DECLINED",
        };

        await request(app)
            .patch(endpoint)
            .send(payload)
            .expect(200);

        await request(app)
            .patch(endpoint)
            .send(payload)
            .expect(409);

        const replacements = Array.from(
            database.snapshot().assignments.values(),
        ).filter(
            (assignment) =>
                assignment.recoveryOfAssignmentId ===
                scenario.assignmentId,
        );

        assert.equal(replacements.length, 1);
    },
);