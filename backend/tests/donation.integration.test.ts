import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

import app from "../src/app.js";

test("GET /api/health should return 200", async () => {

    const response = await request(app)
        .get("/api/health")
        .expect(200);

    assert.equal(response.body.success, true);

    assert.equal(
        response.body.message,
        "FeastRelay API is running"
    );
});

function getValidDonation() {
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

const BASE_URL = "/api/v1/donations";

test("POST /donations should create a donation", async () => {

    const input = getValidDonation();

    const response = await request(app)
        .post(BASE_URL)
        .send(input)
        .expect("Content-Type", /json/)
        .expect(201);

    assert.equal(response.body.success, true);

    assert.equal(
        response.body.data.foodName,
        input.foodName
    );

    assert.equal(
        response.body.data.quantity,
        input.quantity
    );

    assert.equal(
        response.body.data.status,
        "PENDING_APPROVAL"
    );

    assert.ok(response.body.data.id);
    assert.ok(response.body.data.createdAt);
    assert.ok(response.body.data.updatedAt);
});

test("GET /donations should return a list of donations", async () => {

    const created = await request(app)
        .post(BASE_URL)
        .send(getValidDonation())
        .expect(201);

    const response = await request(app)
        .get(BASE_URL)
        .expect(200);

    assert.equal(response.body.success, true);

    assert.ok(Array.isArray(response.body.data));

    assert.equal(
        response.body.count,
        response.body.data.length
    );

    const donationExists = response.body.data.some(
        (donation: { id: string }) =>
            donation.id === created.body.data.id
    );

    assert.equal(donationExists, true);
});

test("GET /donations/:id should return the correct donation", async () => {

    const created = await request(app)
        .post(BASE_URL)
        .send(getValidDonation())
        .expect(201);

    const id = created.body.data.id;

    const response = await request(app)
        .get(`${BASE_URL}/${id}`)
        .expect(200);

    assert.equal(response.body.success, true);

    assert.deepEqual(
        response.body.data,
        created.body.data
    );
});

test("GET /donations/:id should reject unknown IDs", async () => {

    const response = await request(app)
        .get(`${BASE_URL}/unknown-id`)
        .expect(404);

    assert.equal(response.body.success, false);

    assert.equal(
        response.body.message,
        "Donation not found"
    );
});

test("POST /donations should reject negative quantity", async () => {

    const response = await request(app)
        .post(BASE_URL)
        .send({
            ...getValidDonation(),
            quantity: -100
        })
        .expect(400);

    assert.equal(response.body.success, false);

    assert.ok(Array.isArray(response.body.errors));

    assert.ok(response.body.errors.length > 0);
});

test("POST /donations should reject client-defined status", async () => {

    const response = await request(app)
        .post(BASE_URL)
        .send({
            ...getValidDonation(),
            status: "AVAILABLE"
        })
        .expect(400);

    assert.equal(response.body.success, false);
});

test("POST /donations should reject malformed JSON", async () => {

    const response = await request(app)
        .post(BASE_URL)
        .set("Content-Type", "application/json")
        .send('{"quantity": 100,}')
        .expect(400);

    assert.equal(response.body.success, false);

    assert.equal(
        response.body.message,
        "Invalid JSON request body"
    );
});

test("Unknown API route should return JSON 404", async () => {

    const response = await request(app)
        .get("/api/v1/unknown")
        .expect("Content-Type", /json/)
        .expect(404);

    assert.equal(response.body.success, false);

    assert.equal(
        response.body.message,
        "Route not found"
    );
});

