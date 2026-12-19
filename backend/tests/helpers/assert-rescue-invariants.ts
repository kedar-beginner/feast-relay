import assert from "node:assert/strict";

import type {
    DatabaseState,
} from "../../src/database/database.types.js";

import {
    isActiveAssignment,
} from "../../src/modules/assignments/assignment.lifecycle.js";


export function assertRescueInvariants(
    state: DatabaseState,
): void {

    const activeDonationIds = new Set<string>();

    const activeVolunteerIds = new Set<string>();

    const recoveredAssignmentIds = new Set<string>();

    const expectedReservations =
        new Map<string, number>();


    for (const assignment of state.assignments.values()) {

        const donation = state.donations.get(
            assignment.donationId,
        );

        const volunteer = state.volunteers.get(
            assignment.volunteerId,
        );

        const ngo = state.ngos.get(
            assignment.ngoId,
        );

        assert.ok(
            donation,
            `Missing donation for ${assignment.id}`,
        );

        assert.ok(
            volunteer,
            `Missing volunteer for ${assignment.id}`,
        );

        assert.ok(
            ngo,
            `Missing NGO for ${assignment.id}`,
        );

        assert.equal(
            assignment.quantity,
            donation.quantity,
            `Quantity mismatch for ${assignment.id}`,
        );

        if (
            assignment.recoveryOfAssignmentId !== undefined
        ) {

            const originalId =
                assignment.recoveryOfAssignmentId;

            const original =
                state.assignments.get(originalId);

            assert.ok(
                original,
                `Missing original assignment ${originalId}`,
            );

            assert.notEqual(
                originalId,
                assignment.id,
                "Assignment cannot recover itself",
            );

            assert.equal(
                original.donationId,
                assignment.donationId,
                "Recovery must preserve donation ID",
            );

            assert.equal(
                recoveredAssignmentIds.has(originalId),
                false,
                `Duplicate recovery for ${originalId}`,
            );

            recoveredAssignmentIds.add(originalId);
        }

        if (!isActiveAssignment(assignment.status)) {
            continue;
        }

        assert.equal(
            activeDonationIds.has(
                assignment.donationId,
            ),
            false,
            `Multiple active assignments for donation ${assignment.donationId}`,
        );

        assert.equal(
            activeVolunteerIds.has(
                assignment.volunteerId,
            ),
            false,
            `Volunteer ${assignment.volunteerId} is double booked`,
        );

        activeDonationIds.add(
            assignment.donationId,
        );

        activeVolunteerIds.add(
            assignment.volunteerId,
        );

        const existingReservation =
            expectedReservations.get(
                assignment.ngoId,
            ) ?? 0;

        expectedReservations.set(
            assignment.ngoId,

            existingReservation + assignment.quantity,
        );
    }


    for (const ngo of state.ngos.values()) {

        assert.ok(
            ngo.reservedCapacity >= 0,
            `Negative reserved capacity for ${ngo.id}`,
        );

        assert.ok(
            ngo.receivedQuantity >= 0,
            `Negative received quantity for ${ngo.id}`,
        );

        assert.ok(
            ngo.reservedCapacity +
                ngo.receivedQuantity <=
                ngo.totalCapacity,

            `NGO capacity exceeded for ${ngo.id}`,
        );

        const expected =
            expectedReservations.get(ngo.id) ?? 0;

        assert.equal(
            ngo.reservedCapacity,
            expected,
            `Reservation mismatch for NGO ${ngo.id}`,
        );
    }
}