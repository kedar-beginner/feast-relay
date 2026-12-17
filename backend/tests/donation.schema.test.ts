import test from "node:test";
import assert from "node:assert/strict";

import { createDonationSchema } from
    "../src/modules/donations/donation.schema.js";

function getValidDonation() {
    return {
        donorName: "Royal Caterers",
        foodName: "Vegetable Biryani",
        quantity: 100,
        foodType: "VEG",
        pickupAddress: "Dispur, Guwahati",
        latitude: 26.1433,
        longitude: 91.7898,

        pickupAvailableAt: new Date(
            Date.now() + 30 * 60 * 1000
        ).toISOString(),

        deliveryDeadline: new Date(
            Date.now() + 120 * 60 * 1000
        ).toISOString()
    };
}

test("should accept a valid donation", () => {
    const result = createDonationSchema.safeParse(
        getValidDonation()
    );

    assert.equal(result.success, true);
});

test("should reject negative quantity", () => {
    const result = createDonationSchema.safeParse({
        ...getValidDonation(),
        quantity: -10
    });

    assert.equal(result.success, false);
});

test("should reject invalid latitude", () => {
    const result = createDonationSchema.safeParse({
        ...getValidDonation(),
        latitude: 200
    });

    assert.equal(result.success, false);
});

test("should reject unsupported food type", () => {
    const result = createDonationSchema.safeParse({
        ...getValidDonation(),
        foodType: "INVALID"
    });

    assert.equal(result.success, false);
});

test("should reject an expired deadline", () => {
    const result = createDonationSchema.safeParse({
        ...getValidDonation(),
        deliveryDeadline: new Date(
            Date.now() - 60000
        ).toISOString()
    });

    assert.equal(result.success, false);
});

test("should reject deadline before pickup", () => {
    const result = createDonationSchema.safeParse({
        ...getValidDonation(),

        deliveryDeadline: new Date(
            Date.now() + 10 * 60 * 1000
        ).toISOString()
    });

    assert.equal(result.success, false);
});

test("should reject user-defined donation status", () => {
    const result = createDonationSchema.safeParse({
        ...getValidDonation(),
        status: "AVAILABLE"
    });

    assert.equal(result.success, false);
});