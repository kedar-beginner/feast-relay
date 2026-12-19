import test from "node:test";

import assert from "node:assert/strict";

import request from "supertest";

import app from "../src/app.js";

import {
    database,
} from "../src/database/database.instance.js";

import {
    createRescueScenario,
} from "./helpers/rescue-scenario.js";

import {
    buildRecoveryExclusions,
} from "../src/modules/recovery/recovery.exclusions.js";

test(
    "rejected volunteer should be excluded from recovery",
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

        const state = database.snapshot();

        const result = buildRecoveryExclusions(
            scenario.donationId,
            Array.from(state.assignments.values()),
        );

        assert.equal(
            result.excludedVolunteerIds.has(
                scenario.volunteerId,
            ),
            true,
        );

        assert.equal(
            result.excludedNgoIds.size,
            0,
        );

        assert.equal(result.recoveryAttempts, 0);
    },
);

test(
    "unavailable NGO should be excluded without excluding volunteer",
    async () => {

        const scenario = await createRescueScenario();

        await request(app)
            .patch(
                `/api/v1/assignments/${scenario.assignmentId}/cancel`,
            )
            .send({
                expectedVersion: scenario.version,
                reasonCode: "NGO_UNAVAILABLE",
            })
            .expect(200);

        const state = database.snapshot();

        const result = buildRecoveryExclusions(
            scenario.donationId,
            Array.from(state.assignments.values()),
        );

        assert.equal(
            result.excludedNgoIds.has(scenario.ngoId),
            true,
        );

        assert.equal(
            result.excludedVolunteerIds.size,
            0,
        );
    },
);

test(
    "active assignment should not create exclusions",
    async () => {

        const scenario = await createRescueScenario();

        const state = database.snapshot();

        const result = buildRecoveryExclusions(
            scenario.donationId,
            Array.from(state.assignments.values()),
        );

        assert.equal(result.excludedVolunteerIds.size, 0);

        assert.equal(result.excludedNgoIds.size, 0);
    },
);

test(
    "unrelated donation history should be ignored",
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

        const state = database.snapshot();

        const result = buildRecoveryExclusions(
            "unrelated-donation",
            Array.from(state.assignments.values()),
        );

        assert.equal(result.excludedVolunteerIds.size, 0);

        assert.equal(result.excludedNgoIds.size, 0);

        assert.equal(result.recoveryAttempts, 0);
    },
);