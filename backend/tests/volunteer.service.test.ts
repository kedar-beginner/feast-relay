import test from "node:test";
import assert from "node:assert/strict";

import { VolunteerService } from
    "../src/modules/volunteers/volunteer.service.js";

import { InMemoryVolunteerRepository } from
    "../src/modules/volunteers/volunteer.repository.js";

import { AppError } from
    "../src/errors/AppError.js";

import type { CreateVolunteerInput } from
    "../src/modules/volunteers/volunteer.schema.js";

function getVolunteerInput(): CreateVolunteerInput {
    return {
        name: "Demo Volunteer",
        phone: "9000000000",
        vehicleType: "BIKE",
        capacity: 80,
        latitude: 26.1433,
        longitude: 91.7898
    };
}

function setup() {
    const repository = new InMemoryVolunteerRepository();

    const service = new VolunteerService(repository);

    return { repository, service };
}

test("new volunteer should be offline", async () => {

    const { service } = setup();

    const volunteer = await service.createVolunteer(
        getVolunteerInput()
    );

    assert.equal(volunteer.status, "OFFLINE");
});

test("offline volunteer can become available", async () => {

    const { service } = setup();

    const volunteer = await service.createVolunteer(
        getVolunteerInput()
    );

    const updated = await service.updateAvailability(
        volunteer.id,
        { status: "AVAILABLE" }
    );

    assert.equal(updated.status, "AVAILABLE");
});

test("available volunteer can go offline", async () => {

    const { service } = setup();

    const volunteer = await service.createVolunteer(
        getVolunteerInput()
    );

    await service.updateAvailability(
        volunteer.id,
        { status: "AVAILABLE" }
    );

    const updated = await service.updateAvailability(
        volunteer.id,
        { status: "OFFLINE" }
    );

    assert.equal(updated.status, "OFFLINE");
});

for (const currentStatus of [
    "ASSIGNED",
    "ON_DELIVERY"
] as const) {

    for (const requestedStatus of [
        "AVAILABLE",
        "OFFLINE"
    ] as const) {

        test(
            `should prevent ${currentStatus} to ${requestedStatus} manual transition`,
            async () => {

                const { repository, service } = setup();

                const volunteer = await service.createVolunteer(
                    getVolunteerInput()
                );

                await repository.update({
                    ...volunteer,
                    status: currentStatus
                });

                await assert.rejects(
                    service.updateAvailability(
                        volunteer.id,
                        { status: requestedStatus }
                    ),
                    (error: unknown) => {
                        return (
                            error instanceof AppError &&
                            error.statusCode === 409
                        );
                    }
                );

                const stored = await repository.findById(
                    volunteer.id
                );

                assert.equal(stored?.status, currentStatus);
            }
        );
    }
}