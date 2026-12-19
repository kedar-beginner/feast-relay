import test from "node:test";

import assert from "node:assert/strict";

import request from "supertest";


process.env.AUTO_RECOVERY_ON_REJECTION = "false";

process.env.AUTO_RECOVERY_ON_CANCELLATION = "false";

process.env.AUTO_RECOVERY_ON_TIMEOUT = "true";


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


const timeoutEndpoint =
    "/api/v1/assignments/process-timeouts";


test(
    "should automatically recover an acceptance timeout",
    async (t) => {

        t.mock.timers.enable({
            apis: ["Date"],

            now: Date.parse(
                "2026-12-19T12:00:00.000Z",
            ),
        });

        const scenario = await createRescueScenario();

        await registerVolunteer();

        t.mock.timers.tick(6 * 60_000);

        const response = await request(app)
            .post(timeoutEndpoint)
            .send({})
            .expect(200);

        const result = response.body.data;

        assert.ok(
            result.timedOutAssignmentIds.includes(
                scenario.assignmentId,
            ),
        );

        const state = database.snapshot();

        const original = state.assignments.get(
            scenario.assignmentId,
        );

        assert.equal(
            original?.status,
            "TIMED_OUT",
        );

        const replacements = Array.from(
            state.assignments.values(),
        ).filter(
            (assignment) =>
                assignment.recoveryOfAssignmentId ===
                scenario.assignmentId,
        );

        assert.equal(replacements.length, 1);

        const replacement = replacements[0];

        assert.ok(replacement);

        assert.equal(
            replacement.status,
            "ASSIGNED",
        );

        assert.notEqual(
            replacement.volunteerId,
            scenario.volunteerId,
        );

        assert.equal(
            replacement.history[0]?.actor,
            "SYSTEM",
        );

        assert.equal(
            state.volunteers.get(
                scenario.volunteerId,
            )?.status,
            "OFFLINE",
        );

        assert.equal(
            state.donations.get(
                scenario.donationId,
            )?.status,
            "ASSIGNED",
        );

        assert.ok(
            result.recovery.recoveredCount >= 1,
        );
    },
);


test(
    "assignment should remain active before acceptance deadline",
    async (t) => {

        t.mock.timers.enable({
            apis: ["Date"],

            now: Date.parse(
                "2026-12-19T12:00:00.000Z",
            ),
        });

        const scenario = await createRescueScenario();

        t.mock.timers.tick(2 * 60_000);

        const response = await request(app)
            .post(timeoutEndpoint)
            .send({})
            .expect(200);

        assert.equal(
            response.body.data
                .timedOutAssignmentIds.includes(
                    scenario.assignmentId,
                ),
            false,
        );

        const state = database.snapshot();

        assert.equal(
            state.assignments.get(
                scenario.assignmentId,
            )?.status,
            "ASSIGNED",
        );
    },
);


test(
    "processing timeouts twice should not duplicate a replacement",
    async (t) => {

        t.mock.timers.enable({
            apis: ["Date"],

            now: Date.parse(
                "2026-12-19T12:00:00.000Z",
            ),
        });

        const scenario = await createRescueScenario();

        await registerVolunteer();

        await registerVolunteer();

        t.mock.timers.tick(6 * 60_000);

        await request(app)
            .post(timeoutEndpoint)
            .send({})
            .expect(200);

        await request(app)
            .post(timeoutEndpoint)
            .send({})
            .expect(200);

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


test(
    "expired donation should not receive a replacement",
    async (t) => {

        t.mock.timers.enable({
            apis: ["Date"],

            now: Date.parse(
                "2026-12-19T12:00:00.000Z",
            ),
        });

        const scenario = await createRescueScenario();

        await registerVolunteer();

        const donation =
            database.snapshot().donations.get(
                scenario.donationId,
            );

        assert.ok(donation);

        const advanceBy =
            Date.parse(donation.deliveryDeadline) -
            Date.now() +
            60_000;

        t.mock.timers.tick(advanceBy);

        await request(app)
            .post(timeoutEndpoint)
            .send({})
            .expect(200);

        const state = database.snapshot();

        const replacements = Array.from(
            state.assignments.values(),
        ).filter(
            (assignment) =>
                assignment.recoveryOfAssignmentId ===
                scenario.assignmentId,
        );

        assert.equal(replacements.length, 0);

        assert.equal(
            state.donations.get(
                scenario.donationId,
            )?.status,
            "EXPIRED",
        );
    },
);