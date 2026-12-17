import test from "node:test";
import assert from "node:assert/strict";

import { DonationService } from
    "../src/modules/donations/donation.service.js";

import { InMemoryDonationRepository } from
    "../src/modules/donations/donation.repository.js";

import type { CreateDonationInput } from
    "../src/modules/donations/donation.schema.js";

function getDonationInput(): CreateDonationInput {
    const now = Date.now();

    return {
        donorName: "Royal Caterers",
        foodName: "Vegetable Biryani",
        quantity: 100,
        foodType: "VEG",

        pickupAddress: "Dispur, Guwahati",
        latitude: 26.1433,
        longitude: 91.7898,

        pickupAvailableAt: new Date(
            now + 30 * 60 * 1000
        ).toISOString(),

        deliveryDeadline: new Date(
            now + 120 * 60 * 1000
        ).toISOString()
    };
}

function setup() {
    const repository = new InMemoryDonationRepository();

    const service = new DonationService(repository);

    return { repository, service };
}

test("should create a donation with a UUID", async () => {
    const { service } = setup();

    const donation = await service.createDonation(
        getDonationInput()
    );

    assert.match(
        donation.id,
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );
});

test("should assign pending approval status", async () => {
    const { service } = setup();

    const donation = await service.createDonation(
        getDonationInput()
    );

    assert.equal(donation.status, "PENDING_APPROVAL");
});

test("should generate matching creation and update timestamps", async () => {
    const { service } = setup();

    const donation = await service.createDonation(
        getDonationInput()
    );

    assert.equal(donation.createdAt, donation.updatedAt);

    assert.ok(Number.isFinite(Date.parse(donation.createdAt)));
});

test("should generate different IDs for different donations", async () => {
    const { service } = setup();

    const first = await service.createDonation(
        getDonationInput()
    );

    const second = await service.createDonation(
        getDonationInput()
    );

    assert.notEqual(first.id, second.id);
});

test("should retrieve a created donation by ID", async () => {
    const { service } = setup();

    const donation = await service.createDonation(
        getDonationInput()
    );

    const result = await service.getDonationById(
        donation.id
    );

    assert.deepEqual(result, donation);
});

test("should return null for a missing donation", async () => {
    const { service } = setup();

    const result = await service.getDonationById(
        "unknown-id"
    );

    assert.equal(result, null);
});

test("should retrieve all created donations", async () => {
    const { service } = setup();

    await service.createDonation(getDonationInput());
    await service.createDonation(getDonationInput());

    const donations = await service.getAllDonations();

    assert.equal(donations.length, 2);
});