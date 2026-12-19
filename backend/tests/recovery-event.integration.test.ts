import test from "node:test";

import assert from "node:assert/strict";

import { randomUUID } from "node:crypto";

import request from "supertest";


process.env.AUTO_RECOVERY_ON_REJECTION = "true";

process.env.AUTO_RECOVERY_ON_CANCELLATION = "true";

process.env.AUTO_RECOVERY_ON_TIMEOUT = "true";

process.env.TIMEOUT_SCHEDULER_ENABLED = "false";


const { default: app } = await import(
    "../src/app.js"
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


test(
    "unsuccessful recovery should record an event",
    async () => {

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

        const events =
            recoveryEventRepository.findByAssignmentId(
                scenario.assignmentId,
            );

        assert.equal(events.length, 1);

        const event = events[0];

        assert.ok(event);

        assert.equal(
            event.source,
            "VOLUNTEER_REJECTION",
        );

        assert.equal(
            event.outcome,
            "NO_REPLACEMENT_FOUND",
        );

        assert.equal(
            event.requiresManualIntervention,
            true,
        );
    },
);


test(
    "automatic rejection recovery should record replacement ID",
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

        const replacement =
            response.body.data.recovery.replacement;

        assert.ok(replacement);

        const events =
            recoveryEventRepository.findByAssignmentId(
                scenario.assignmentId,
            );

        assert.equal(events.length, 1);

        const event = events[0];

        assert.ok(event);

        assert.equal(event.outcome, "RECOVERED");

        assert.equal(
            event.replacementAssignmentId,
            replacement.id,
        );

        assert.equal(
            event.source,
            "VOLUNTEER_REJECTION",
        );

        assert.ok(event.executionDurationMs >= 0);
    },
);


test(
    "cancellation recovery should record correct source",
    async () => {

        const scenario = await createRescueScenario();

        await registerVolunteer();

        await request(app)
            .patch(
                `/api/v1/assignments/${scenario.assignmentId}/cancel`,
            )
            .send({
                expectedVersion: scenario.version,

                reasonCode: "VEHICLE_BREAKDOWN",
            })
            .expect(200);

        const events =
            recoveryEventRepository.findByAssignmentId(
                scenario.assignmentId,
            );

        assert.equal(events.length, 1);

        assert.equal(
            events[0]?.source,
            "ASSIGNMENT_CANCELLATION",
        );
    },
);


test(
    "manual recovery should record manual source",
    async () => {

        const scenario = await createRescueScenario();

        await request(app)
            .post(
                `/api/v1/assignments/${scenario.assignmentId}/recover`,
            )
            .send({})
            .expect(200);

        const events =
            recoveryEventRepository.findByAssignmentId(
                scenario.assignmentId,
            );

        assert.equal(events.length, 1);

        assert.equal(events[0]?.source, "MANUAL");

        assert.equal(
            events[0]?.outcome,
            "SEARCH_SKIPPED",
        );
    },
);


test(
    "replayed recovery should not duplicate event records",
    async () => {

        const scenario = await createRescueScenario();

        await registerVolunteer();

        await request(app)
            .patch(
                `/api/v1/assignments/${scenario.assignmentId}/reject`,
            )
            .send({
                expectedVersion: scenario.version,

                reasonCode: "VOLUNTEER_DECLINED",
            })
            .expect(200);

        const endpoint =
            `/api/v1/assignments/${scenario.assignmentId}/recover`;

        for (let index = 0; index < 5; index++) {

            const response = await request(app)
                .post(endpoint)
                .send({})
                .expect(200);

            assert.equal(
                response.body.data.outcome,
                "ALREADY_RECOVERED",
            );
        }

        const events =
            recoveryEventRepository.findByAssignmentId(
                scenario.assignmentId,
            );

        assert.equal(events.length, 1);
    },
);


test(
    "unknown assignment should not create analytics events",
    async () => {

        const assignmentId = randomUUID();

        await request(app)
            .post(
                `/api/v1/assignments/${assignmentId}/recover`,
            )
            .send({})
            .expect(404);

        const events =
            recoveryEventRepository.findByAssignmentId(
                assignmentId,
            );

        assert.equal(events.length, 0);
    },
);


test(
    "timeout recovery should record timeout source",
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

        await request(app)
            .post(
                "/api/v1/assignments/process-timeouts",
            )
            .send({})
            .expect(200);

        const events =
            recoveryEventRepository.findByAssignmentId(
                scenario.assignmentId,
            );

        assert.equal(events.length, 1);

        assert.equal(
            events[0]?.source,
            "ACCEPTANCE_TIMEOUT",
        );
    },
);