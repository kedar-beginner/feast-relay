import test from "node:test";

import assert from "node:assert/strict";

import request from "supertest";


process.env.AUTO_RECOVERY_ON_REJECTION = "true";

process.env.AUTO_RECOVERY_ON_CANCELLATION = "true";

process.env.AUTO_RECOVERY_ON_TIMEOUT = "true";

process.env.TIMEOUT_SCHEDULER_ENABLED = "false";


const { default: app } = await import(
    "../src/app.js"
);

const { database } = await import(
    "../src/database/database.instance.js"
);

const {
    recoveryEventRepository,
} = await import(
    "../src/modules/analytics/recovery-event.instance.js"
);

const {
    createRescueScenario,
    registerVolunteer,
} = await import(
    "./helpers/rescue-scenario.js"
);


const endpoint = "/api/v1/analytics/recovery";


async function getAnalytics() {

    const response = await request(app)
        .get(endpoint)
        .expect(200);

    return response.body.data;
}


test(
    "analytics API should return valid response structure",
    async () => {

        const response = await request(app)
            .get(endpoint)
            .expect(200);

        assert.equal(
            response.body.success,
            true,
        );

        const data = response.body.data;

        assert.ok(data.assignments);

        assert.ok(data.operations);

        assert.ok(data.retention);

        assert.ok(
            Number.isFinite(
                Date.parse(data.generatedAt),
            ),
        );

        assert.equal(
            response.headers["cache-control"],
            "no-store",
        );
    },
);


test(
    "analytics API should reject unsupported filters",
    async () => {

        const response = await request(app)
            .get(endpoint)
            .query({
                days: 7,
            })
            .expect(400);

        assert.equal(
            response.body.success,
            false,
        );
    },
);


test(
    "new assignment should increase assignment count",
    async () => {

        const before = await getAnalytics();

        await createRescueScenario();

        const after = await getAnalytics();

        assert.equal(
            after.assignments.totalAssignments,

            before.assignments.totalAssignments + 1,
        );

        assert.equal(
            after.assignments.uniqueDonations,

            before.assignments.uniqueDonations + 1,
        );
    },
);


test(
    "automatic recovery should update analytics",
    async () => {

        const scenario = await createRescueScenario();

        await registerVolunteer();

        const before = await getAnalytics();

        const rejection = await request(app)
            .patch(
                `/api/v1/assignments/${scenario.assignmentId}/reject`,
            )
            .send({
                expectedVersion: scenario.version,

                reasonCode: "VOLUNTEER_DECLINED",
            })
            .expect(200);

        assert.equal(
            rejection.body.data.recovery.outcome,
            "RECOVERED",
        );

        const after = await getAnalytics();

        assert.equal(
            after.assignments.disruptionCount,

            before.assignments.disruptionCount + 1,
        );

        assert.equal(
            after.assignments.recoveryAssignments,

            before.assignments.recoveryAssignments + 1,
        );

        assert.equal(
            after.operations.successfulRecoveryCount,

            before.operations.successfulRecoveryCount + 1,
        );

        assert.equal(
            after.operations.eventsBySource
                .VOLUNTEER_REJECTION,

            before.operations.eventsBySource
                .VOLUNTEER_REJECTION + 1,
        );
    },
);


test(
    "replayed recovery should not inflate analytics",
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

        assert.equal(
            rejection.body.data.recovery.outcome,
            "RECOVERED",
        );

        const before = await getAnalytics();

        for (let index = 0; index < 5; index++) {

            await request(app)
                .post(
                    `/api/v1/assignments/${scenario.assignmentId}/recover`,
                )
                .send({})
                .expect(200);
        }

        const after = await getAnalytics();

        assert.deepEqual(
            after.assignments,
            before.assignments,
        );

        assert.deepEqual(
            after.operations,
            before.operations,
        );
    },
);


test(
    "analytics endpoint should not mutate application state",
    async () => {

        const before = database.snapshot();

        const eventsBefore =
            recoveryEventRepository.findAll();

        await getAnalytics();

        await getAnalytics();

        await getAnalytics();

        assert.deepEqual(
            database.snapshot(),
            before,
        );

        assert.deepEqual(
            recoveryEventRepository.findAll(),
            eventsBefore,
        );
    },
);


test(
    "analytics should include event retention information",
    async () => {

        const data = await getAnalytics();

        assert.equal(
            data.retention.retainedEvents,

            recoveryEventRepository.count(),
        );

        assert.equal(
            data.retention.droppedEvents,

            recoveryEventRepository.droppedCount(),
        );

        assert.equal(
            data.retention.hasEvictedEvents,

            recoveryEventRepository.droppedCount() > 0,
        );
    },
);


test(
    "analytics should not expose individual rescue records",
    async () => {

        const scenario = await createRescueScenario();

        const data = await getAnalytics();

        const serialized = JSON.stringify(data);

        assert.equal(
            serialized.includes(scenario.volunteerId),
            false,
        );

        assert.equal(
            serialized.includes(scenario.donationId),
            false,
        );

        assert.equal(
            serialized.includes(scenario.assignmentId),
            false,
        );

        assert.equal(
            serialized.includes(scenario.ngoId),
            false,
        );
    },
);