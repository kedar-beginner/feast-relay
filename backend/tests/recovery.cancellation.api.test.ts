import test from "node:test";

import assert from "node:assert/strict";

import request from "supertest";


process.env.AUTO_RECOVERY_ON_REJECTION = "false";

process.env.AUTO_RECOVERY_ON_CANCELLATION = "true";


const { default: app } = await import(
    "../src/app.js"
);

const { database } = await import(
    "../src/database/database.instance.js"
);

const {
    createRescueScenario,
    registerVolunteer,
    registerNgo,
} = await import(
    "./helpers/rescue-scenario.js"
);


test(
    "vehicle breakdown should automatically find another volunteer",
    async () => {

        const scenario = await createRescueScenario();

        await registerVolunteer();

        const response = await request(app)
            .patch(
                `/api/v1/assignments/${scenario.assignmentId}/cancel`,
            )
            .send({
                expectedVersion: scenario.version,

                reasonCode: "VEHICLE_BREAKDOWN",
            })
            .expect(200);

        const result = response.body.data;

        assert.equal(
            result.status,
            "CANCELLED",
        );

        assert.equal(
            result.recovery.outcome,
            "RECOVERED",
        );

        assert.notEqual(
            result.recovery.replacement.volunteerId,
            scenario.volunteerId,
        );

        assert.equal(
            result.recovery.replacement.donationId,
            scenario.donationId,
        );

        const state = database.snapshot();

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
    },
);


test(
    "unavailable volunteer should be replaced",
    async () => {

        const scenario = await createRescueScenario();

        await registerVolunteer();

        const response = await request(app)
            .patch(
                `/api/v1/assignments/${scenario.assignmentId}/cancel`,
            )
            .send({
                expectedVersion: scenario.version,

                reasonCode: "VOLUNTEER_UNAVAILABLE",
            })
            .expect(200);

        const recovery = response.body.data.recovery;

        assert.equal(
            recovery.outcome,
            "RECOVERED",
        );

        assert.notEqual(
            recovery.replacement.volunteerId,
            scenario.volunteerId,
        );

        const state = database.snapshot();

        assert.equal(
            state.volunteers.get(
                scenario.volunteerId,
            )?.status,
            "OFFLINE",
        );
    },
);


test(
    "NGO unavailability should find another NGO",
    async () => {

        const scenario = await createRescueScenario();

        await registerNgo({
            name: "Alternative Food Rescue NGO",
        });

        const response = await request(app)
            .patch(
                `/api/v1/assignments/${scenario.assignmentId}/cancel`,
            )
            .send({
                expectedVersion: scenario.version,

                reasonCode: "NGO_UNAVAILABLE",
            })
            .expect(200);

        const recovery = response.body.data.recovery;

        assert.equal(
            recovery.outcome,
            "RECOVERED",
        );

        assert.notEqual(
            recovery.replacement.ngoId,
            scenario.ngoId,
        );

        const state = database.snapshot();

        const originalNgo = state.ngos.get(
            scenario.ngoId,
        );

        assert.ok(originalNgo);

        assert.equal(
            originalNgo.reservedCapacity,
            0,
        );

        const replacementNgo = state.ngos.get(
            recovery.replacement.ngoId,
        );

        assert.ok(replacementNgo);

        assert.ok(
            replacementNgo.reservedCapacity >=
                recovery.replacement.quantity,
        );
    },
);


test(
    "traffic disruption should search for another volunteer",
    async () => {

        const scenario = await createRescueScenario();

        await registerVolunteer();

        const response = await request(app)
            .patch(
                `/api/v1/assignments/${scenario.assignmentId}/cancel`,
            )
            .send({
                expectedVersion: scenario.version,

                reasonCode: "TRAFFIC_DISRUPTION",
            })
            .expect(200);

        const recovery = response.body.data.recovery;

        assert.equal(
            recovery.outcome,
            "RECOVERED",
        );

        assert.notEqual(
            recovery.replacement.volunteerId,
            scenario.volunteerId,
        );
    },
);


test(
    "coordinator cancellation should not trigger automatic recovery",
    async () => {

        const scenario = await createRescueScenario();

        await registerVolunteer();

        const response = await request(app)
            .patch(
                `/api/v1/assignments/${scenario.assignmentId}/cancel`,
            )
            .send({
                expectedVersion: scenario.version,

                reasonCode: "COORDINATOR_CANCELLED",
            })
            .expect(200);

        assert.equal(
            response.body.data.status,
            "CANCELLED",
        );

        assert.equal(
            response.body.data.recovery,
            undefined,
        );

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
            "AVAILABLE",
        );
    },
);


test(
    "unspecified cancellation should require coordinator review",
    async () => {

        const scenario = await createRescueScenario();

        await registerVolunteer();

        const response = await request(app)
            .patch(
                `/api/v1/assignments/${scenario.assignmentId}/cancel`,
            )
            .send({
                expectedVersion: scenario.version,

                reasonCode: "OTHER",
            })
            .expect(200);

        assert.equal(
            response.body.data.status,
            "CANCELLED",
        );

        assert.equal(
            response.body.data.recovery,
            undefined,
        );

        const state = database.snapshot();

        const replacements = Array.from(
            state.assignments.values(),
        ).filter(
            (assignment) =>
                assignment.recoveryOfAssignmentId ===
                scenario.assignmentId,
        );

        assert.equal(replacements.length, 0);
    },
);


test(
    "manual recovery after automatic cancellation recovery should be idempotent",
    async () => {

        const scenario = await createRescueScenario();

        await registerVolunteer();

        const cancellation = await request(app)
            .patch(
                `/api/v1/assignments/${scenario.assignmentId}/cancel`,
            )
            .send({
                expectedVersion: scenario.version,

                reasonCode: "VEHICLE_BREAKDOWN",
            })
            .expect(200);

        const replacement =
            cancellation.body.data.recovery.replacement;

        assert.ok(replacement);

        const before = database.snapshot();

        const recovery = await request(app)
            .post(
                `/api/v1/assignments/${scenario.assignmentId}/recover`,
            )
            .send({})
            .expect(200);

        assert.equal(
            recovery.body.data.outcome,
            "ALREADY_RECOVERED",
        );

        assert.equal(
            recovery.body.data.replacement.id,
            replacement.id,
        );

        assert.deepEqual(
            database.snapshot(),
            before,
        );
    },
);


test(
    "duplicate cancellation should not create duplicate recovery",
    async () => {

        const scenario = await createRescueScenario();

        await registerVolunteer();

        const endpoint =
            `/api/v1/assignments/${scenario.assignmentId}/cancel`;

        const payload = {
            expectedVersion: scenario.version,

            reasonCode: "VEHICLE_BREAKDOWN",
        };

        await request(app)
            .patch(endpoint)
            .send(payload)
            .expect(200);

        await request(app)
            .patch(endpoint)
            .send(payload)
            .expect(409);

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
    "cancellation recovery flag should not enable rejection recovery",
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

        assert.equal(
            response.body.data.status,
            "REJECTED",
        );

        assert.equal(
            response.body.data.recovery,
            undefined,
        );
    },
);