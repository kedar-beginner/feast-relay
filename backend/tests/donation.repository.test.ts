import test from "node:test";
import assert from "node:assert/strict";

import { InMemoryDonationRepository } from
    "../src/modules/donations/donation.repository.js";

import type { Donation } from
    "../src/modules/donations/donation.types.js";

function getDonation(id: string): Donation {
    const now = Date.now();

    return {
        id,
        donorName: "Royal Caterers",
        foodName: "Vegetable Biryani",
        quantity: 100,
        foodType: "VEG",

        pickupAddress: "Dispur, Guwahati",
        latitude: 26.1433,
        longitude: 91.7898,

        pickupAvailableAt: new Date(now).toISOString(),

        deliveryDeadline: new Date(
            now + 120 * 60 * 1000
        ).toISOString(),

        status: "PENDING_APPROVAL",

        createdAt: new Date(now).toISOString(),
        updatedAt: new Date(now).toISOString()
    };
}

test("should create and retrieve a donation", async () => {
    const repository = new InMemoryDonationRepository();

    const donation = getDonation("D101");

    await repository.create(donation);

    const result = await repository.findById("D101");

    assert.deepEqual(result, donation);
});

test("should return null for unknown donation", async () => {
    const repository = new InMemoryDonationRepository();

    const result = await repository.findById("UNKNOWN");

    assert.equal(result, null);
});

test("should retrieve all donations", async () => {
    const repository = new InMemoryDonationRepository();

    await repository.create(getDonation("D101"));
    await repository.create(getDonation("D102"));

    const result = await repository.findAll();

    assert.equal(result.length, 2);
});

test("should reject duplicate donation IDs", async () => {
    const repository = new InMemoryDonationRepository();

    await repository.create(getDonation("D101"));

    await assert.rejects(
        repository.create(getDonation("D101")),
        /Donation already exists/
    );
});

test("should protect stored data from external mutation", async () => {
    const repository = new InMemoryDonationRepository();

    const donation = getDonation("D101");

    await repository.create(donation);

    donation.quantity = 500;

    const result = await repository.findById("D101");

    assert.equal(result?.quantity, 100);
});