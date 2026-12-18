import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

import app from "../src/app.js";

const BASE_URL = "/api/v1/volunteers";

function getValidVolunteer() {
    return {
        name: "Demo Volunteer",
        phone: "9000000000",
        vehicleType: "BIKE",
        capacity: 80,
        latitude: 26.1433,
        longitude: 91.7898
    };
}

async function registerVolunteer() {
    const response = await request(app)
        .post(BASE_URL)
        .send(getValidVolunteer())
        .expect(201);

    return response.body.data;
}

test("should register a volunteer", async () => {

    const volunteer = await registerVolunteer();

    assert.ok(volunteer.id);

    assert.equal(volunteer.name, "Demo Volunteer");

    assert.equal(volunteer.capacity, 80);

    assert.equal(volunteer.status, "OFFLINE");
});

test("should retrieve a volunteer by ID", async () => {

    const volunteer = await registerVolunteer();

    const response = await request(app)
        .get(`${BASE_URL}/${volunteer.id}`)
        .expect(200);

    assert.deepEqual(response.body.data, volunteer);
});

test("should retrieve all volunteers", async () => {

    const volunteer = await registerVolunteer();

    const response = await request(app)
        .get(BASE_URL)
        .expect(200);

    assert.ok(Array.isArray(response.body.data));

    assert.equal(
        response.body.count,
        response.body.data.length
    );

    assert.ok(
        response.body.data.some(
            (v: { id: string }) => v.id === volunteer.id
        )
    );
});

test("should reject invalid phone number", async () => {

    await request(app)
        .post(BASE_URL)
        .send({
            ...getValidVolunteer(),
            phone: "12345"
        })
        .expect(400);
});

test("should reject negative capacity", async () => {

    await request(app)
        .post(BASE_URL)
        .send({
            ...getValidVolunteer(),
            capacity: -50
        })
        .expect(400);
});

test("should reject unsupported vehicle type", async () => {

    await request(app)
        .post(BASE_URL)
        .send({
            ...getValidVolunteer(),
            vehicleType: "HELICOPTER"
        })
        .expect(400);
});

test("should update volunteer availability", async () => {

    const volunteer = await registerVolunteer();

    const response = await request(app)
        .patch(`${BASE_URL}/${volunteer.id}/availability`)
        .send({
            status: "AVAILABLE"
        })
        .expect(200);

    assert.equal(response.body.data.status, "AVAILABLE");
});

test("should update volunteer location", async () => {

    const volunteer = await registerVolunteer();

    const response = await request(app)
        .patch(`${BASE_URL}/${volunteer.id}/location`)
        .send({
            latitude: 26.1753,
            longitude: 91.7509
        })
        .expect(200);

    assert.equal(response.body.data.latitude, 26.1753);

    assert.equal(response.body.data.longitude, 91.7509);
});

test("should reject invalid geographical coordinates", async () => {

    const volunteer = await registerVolunteer();

    await request(app)
        .patch(`${BASE_URL}/${volunteer.id}/location`)
        .send({
            latitude: 200,
            longitude: 500
        })
        .expect(400);
});

test("should prevent manual assignment status", async () => {

    const volunteer = await registerVolunteer();

    await request(app)
        .patch(`${BASE_URL}/${volunteer.id}/availability`)
        .send({
            status: "ASSIGNED"
        })
        .expect(400);
});

test("should return 404 for unknown volunteer", async () => {

    await request(app)
        .get(`${BASE_URL}/unknown-id`)
        .expect(404);
});

test("should filter available volunteers correctly", async () => {

    const volunteer = await registerVolunteer();

    await request(app)
        .patch(`${BASE_URL}/${volunteer.id}/availability`)
        .send({
            status: "AVAILABLE"
        })
        .expect(200);

    const response = await request(app)
        .get(`${BASE_URL}?available=true`)
        .expect(200);

    assert.ok(
        response.body.data.some(
            (v: { id: string }) => v.id === volunteer.id
        )
    );

    assert.ok(
        response.body.data.every(
            (v: { status: string }) => v.status === "AVAILABLE"
        )
    );
});