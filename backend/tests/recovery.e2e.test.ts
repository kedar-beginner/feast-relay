import test from "node:test";

import assert from "node:assert/strict";

import request from "supertest";

import {
    setImmediate as waitForImmediate,
} from "node:timers/promises";

import {
    assertRescueInvariants,
} from "./helpers/assert-rescue-invariants.js";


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
    assignmentService,
} = await import(
    "../src/modules/assignments/assignment.routes.js"
);

const {
    TimeoutScheduler,
} = await import(
    "../src/jobs/timeout.scheduler.js"
);

const {
    DEFAULT_RECOVERY_CONFIG,
} = await import(
    "../src/modules/recovery/recovery.config.js"
);

const {
    createRescueScenario,
    registerVolunteer,
} = await import(
    "./helpers/rescue-scenario.js"
);

function verifyInvariants(): void {

    assertRescueInvariants(
        database.snapshot(),
    );
}


function findDonationAssignments(
    donationId: string,
) {

    return Array.from(
        database.snapshot().assignments.values(),
    ).filter(
        (assignment) =>
            assignment.donationId === donationId,
    );
}


async function rejectAssignment(
    assignmentId: string,

    expectedVersion: number,
) {

    const response = await request(app)
        .patch(
            `/api/v1/assignments/${assignmentId}/reject`,
        )
        .send({
            expectedVersion,

            reasonCode: "VOLUNTEER_DECLINED",
        })
        .expect(200);

    return response.body.data;
}


async function performAssignmentAction(
    assignmentId: string,

    action: "accept" | "pickup" | "start-transit" | "deliver",

    expectedVersion: number,
) {

    const response = await request(app)
        .patch(
            `/api/v1/assignments/${assignmentId}/${action}`,
        )
        .send({
            expectedVersion,
        })
        .expect(200);

    return response.body.data;
}

test(
    "E2E: no replacement should preserve donation and release resources",

    async () => {

        const scenario = await createRescueScenario();

        verifyInvariants();

        const result = await rejectAssignment(
            scenario.assignmentId,

            scenario.version,
        );

        assert.equal(
            result.status,
            "REJECTED",
        );

        assert.equal(
            result.recovery.outcome,
            "NO_REPLACEMENT_FOUND",
        );

        assert.equal(
            result.recovery.requiresManualIntervention,
            true,
        );

        assert.equal(
            result.recovery.replacement,
            null,
        );

        const state = database.snapshot();

        assert.equal(
            state.donations.get(
                scenario.donationId,
            )?.status,
            "AVAILABLE",
        );

        assert.equal(
            state.ngos.get(
                scenario.ngoId,
            )?.reservedCapacity,
            0,
        );

        const assignments =
            findDonationAssignments(
                scenario.donationId,
            );

        assert.equal(assignments.length, 1);

        verifyInvariants();
    },
);

test(
    "E2E: rejection followed by timeout should recover and complete delivery",

    async (t) => {

        t.mock.timers.enable({
            apis: ["Date", "setInterval"],

            now: Date.parse(
                "2026-12-19T12:00:00.000Z",
            ),
        });

        const scenario = await createRescueScenario();

        await registerVolunteer();

        await registerVolunteer();

        verifyInvariants();


        // Stage 1: Original assignment

        const initialState = database.snapshot();

        const originalDonation =
            initialState.donations.get(
                scenario.donationId,
            );

        assert.ok(originalDonation);

        assert.equal(
            originalDonation.status,
            "ASSIGNED",
        );


        // Stage 2: First volunteer rejects

        const rejection = await rejectAssignment(
            scenario.assignmentId,

            scenario.version,
        );

        assert.equal(
            rejection.status,
            "REJECTED",
        );

        assert.equal(
            rejection.recovery.outcome,
            "RECOVERED",
        );

        const secondAssignment =
            rejection.recovery.replacement;

        assert.ok(secondAssignment);

        assert.notEqual(
            secondAssignment.volunteerId,
            scenario.volunteerId,
        );

        assert.equal(
            secondAssignment.recoveryOfAssignmentId,
            scenario.assignmentId,
        );

        verifyInvariants();


        // Stage 3: Second volunteer fails to respond

        const scheduler = new TimeoutScheduler(
            assignmentService,

            {
                enabled: true,

                intervalMs: 30000,
            },
        );

        const advanceToDeadline =
            Date.parse(
                secondAssignment.acceptanceDeadline,
            ) - Date.now();

        assert.ok(advanceToDeadline > 0);

        t.mock.timers.tick(advanceToDeadline + 1000);

        scheduler.start();

        try {

            t.mock.timers.tick(30000);

            await waitForImmediate();

        } finally {

            await scheduler.stop();
        }

        const afterTimeout = database.snapshot();

        assert.equal(
            afterTimeout.assignments.get(
                secondAssignment.id,
            )?.status,
            "TIMED_OUT",
        );

        assert.equal(
            afterTimeout.volunteers.get(
                secondAssignment.volunteerId,
            )?.status,
            "OFFLINE",
        );


        // Stage 4: Verify second automatic recovery

        const assignments =
            findDonationAssignments(
                scenario.donationId,
            );

        assert.equal(assignments.length, 3);

        const thirdAssignment = assignments.find(
            (assignment) =>
                assignment.recoveryOfAssignmentId ===
                secondAssignment.id,
        );

        assert.ok(thirdAssignment);

        assert.equal(
            thirdAssignment.status,
            "ASSIGNED",
        );

        assert.notEqual(
            thirdAssignment.volunteerId,
            scenario.volunteerId,
        );

        assert.notEqual(
            thirdAssignment.volunteerId,
            secondAssignment.volunteerId,
        );

        assert.equal(
            thirdAssignment.history[0]?.actor,
            "SYSTEM",
        );

        verifyInvariants();


        // Stage 5: Third volunteer accepts

        const accepted =
            await performAssignmentAction(
                thirdAssignment.id,

                "accept",

                thirdAssignment.version,
            );

        assert.equal(
            accepted.status,
            "ACCEPTED",
        );

        verifyInvariants();


        // Stage 6: Wait until pickup is permitted

        const untilPickup =
            Date.parse(
                originalDonation.pickupAvailableAt,
            ) - Date.now();

        if (untilPickup > 0) {
            t.mock.timers.tick(untilPickup);
        }

        t.mock.timers.tick(60_000);


        // Stage 7: Collect donation

        const pickedUp =
            await performAssignmentAction(
                thirdAssignment.id,

                "pickup",

                accepted.version,
            );

        assert.equal(
            pickedUp.status,
            "PICKED_UP",
        );

        verifyInvariants();


        // Stage 8: Start transit

        t.mock.timers.tick(60_000);

        const inTransit =
            await performAssignmentAction(
                thirdAssignment.id,

                "start-transit",

                pickedUp.version,
            );

        assert.equal(
            inTransit.status,
            "IN_TRANSIT",
        );

        verifyInvariants();


        // Stage 9: Complete delivery

        const beforeDelivery = database.snapshot();

        const receivingNgo =
            beforeDelivery.ngos.get(
                thirdAssignment.ngoId,
            );

        assert.ok(receivingNgo);

        t.mock.timers.tick(10 * 60_000);

        const delivered =
            await performAssignmentAction(
                thirdAssignment.id,

                "deliver",

                inTransit.version,
            );

        assert.equal(
            delivered.status,
            "DELIVERED",
        );


        // Stage 10: Verify final database state

        const finalState = database.snapshot();

        const finalDonation =
            finalState.donations.get(
                scenario.donationId,
            );

        const finalNgo =
            finalState.ngos.get(
                thirdAssignment.ngoId,
            );

        const finalVolunteer =
            finalState.volunteers.get(
                thirdAssignment.volunteerId,
            );

        assert.ok(finalDonation);

        assert.ok(finalNgo);

        assert.ok(finalVolunteer);

        assert.equal(
            finalDonation.status,
            "DELIVERED",
        );

        assert.equal(
            finalVolunteer.status,
            "AVAILABLE",
        );

        assert.equal(
            finalNgo.receivedQuantity,

            receivingNgo.receivedQuantity +
                originalDonation.quantity,
        );

        assert.equal(
            finalNgo.reservedCapacity,

            receivingNgo.reservedCapacity -
                originalDonation.quantity,
        );

        const finalAssignments =
            findDonationAssignments(
                scenario.donationId,
            );

        assert.equal(
            finalAssignments.length,
            3,
        );

        assert.equal(
            finalAssignments.filter(
                (assignment) =>
                    assignment.status === "DELIVERED",
            ).length,
            1,
        );

        assert.equal(
            finalAssignments.filter(
                (assignment) =>
                    assignment.recoveryOfAssignmentId !==
                    undefined,
            ).length,
            2,
        );

        const completedAssignment =
            finalState.assignments.get(
                thirdAssignment.id,
            );

        assert.ok(completedAssignment?.performance);

        verifyInvariants();
    },
);

test(
    "E2E: automatic recovery should stop at configured retry limit",

    async () => {

        const scenario = await createRescueScenario();

        const maximumAttempts =
            DEFAULT_RECOVERY_CONFIG
                .maxAutomaticRecoveryAttempts;

        for (
            let index = 0;

            index < maximumAttempts + 2;

            index++
        ) {
            await registerVolunteer();
        }

        let assignmentId = scenario.assignmentId;

        let version = scenario.version;

        const usedVolunteers = new Set<string>();

        usedVolunteers.add(
            scenario.volunteerId,
        );


        for (
            let attempt = 1;

            attempt <= maximumAttempts;

            attempt++
        ) {

            const result = await rejectAssignment(
                assignmentId,
                version,
            );

            assert.equal(
                result.recovery.outcome,
                "RECOVERED",
            );

            const replacement =
                result.recovery.replacement;

            assert.ok(replacement);

            assert.equal(
                replacement.recoveryOfAssignmentId,
                assignmentId,
            );

            assert.equal(
                usedVolunteers.has(
                    replacement.volunteerId,
                ),
                false,
            );

            usedVolunteers.add(
                replacement.volunteerId,
            );

            assignmentId = replacement.id;

            version = replacement.version;

            verifyInvariants();
        }


        // Reject one more time after exhausting retries.

        const finalRejection =
            await rejectAssignment(
                assignmentId,
                version,
            );

        assert.equal(
            finalRejection.status,
            "REJECTED",
        );

        assert.equal(
            finalRejection.recovery.outcome,
            "SEARCH_SKIPPED",
        );

        assert.equal(
            finalRejection.recovery.decision.decision,
            "RETRY_LIMIT_REACHED",
        );

        assert.equal(
            finalRejection.recovery
                .requiresManualIntervention,
            true,
        );

        assert.equal(
            finalRejection.recovery.replacement,
            null,
        );

        const assignments =
            findDonationAssignments(
                scenario.donationId,
            );

        assert.equal(
            assignments.length,
            maximumAttempts + 1,
        );

        assert.equal(
            usedVolunteers.size,
            maximumAttempts + 1,
        );

        const state = database.snapshot();

        assert.equal(
            state.donations.get(
                scenario.donationId,
            )?.status,
            "AVAILABLE",
        );

        verifyInvariants();
    },
);