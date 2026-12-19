import test from "node:test";

import assert from "node:assert/strict";

import request from "supertest";

import app from "../src/app.js";

const endpoint = "/api/v1/assignments";

let phoneSequence = 0;

async function setupResources() {
  const now = Date.now();

  const donation = await request(app)
    .post("/api/v1/donations")
    .send({
      donorName: "Test Wedding Hall",

      foodName: "Vegetable Pulao",

      foodType: "VEG",

      quantity: 150,

      pickupAddress: "Pan Bazaar, Guwahati",

      latitude: 26.185,

      longitude: 91.746,

      pickupAvailableAt:
        new Date(
          now + 10 * 60_000,
        ).toISOString(),

      deliveryDeadline:
        new Date(
          now + 120 * 60_000,
        ).toISOString(),
    })
    .expect(201);

  const donationId: string =
    donation.body.data.id;

  await request(app)
    .patch(
      `/api/v1/donations/${donationId}/approve`,
    )
    .expect(200);

  phoneSequence++;

  const volunteer = await request(app)
    .post("/api/v1/volunteers")
    .send({
      name: "Demo Volunteer",

      phone: String(
        9000000000 + phoneSequence,
      ),

      vehicleType: "BIKE",

      capacity: 200,

      latitude: 26.182,

      longitude: 91.75,
    })
    .expect(201);

  const volunteerId: string =
    volunteer.body.data.id;

  await request(app)
    .patch(
      `/api/v1/volunteers/${volunteerId}/availability`,
    )
    .send({
      status: "AVAILABLE",
    })
    .expect(200);

  const ngo = await request(app)
    .post("/api/v1/ngos")
    .send({
      name: "Helping Hands",

      address: "Guwahati, Assam",

      latitude: 26.175,

      longitude: 91.72,

      totalCapacity: 500,

      acceptedFoodTypes: ["VEG"],
    })
    .expect(201);

  const ngoId: string = ngo.body.data.id;

  return {
    donationId,
    volunteerId,
    ngoId,
  };
}

test("POST creates a rescue assignment", async () => {
  const input = await setupResources();

  const response = await request(app)
    .post(endpoint)
    .send(input)
    .expect(201);

  assert.equal(response.body.success, true);

  assert.equal(
    response.body.data.status,
    "ASSIGNED",
  );

  assert.equal(response.body.data.quantity, 150);

  assert.equal(response.body.data.version, 1);

  assert.ok(response.body.data.id);
});

test("rejects missing request fields", async () => {
  await request(app)
    .post(endpoint)
    .send({
      donationId: "D1",
    })
    .expect(400);
});

test("rejects client-controlled matching score", async () => {
  await request(app)
    .post(endpoint)
    .send({
      donationId: "D1",

      volunteerId: "V1",

      ngoId: "N1",

      matchingScore: 100,
    })
    .expect(400);
});

test("rejects client-controlled quantity", async () => {
  await request(app)
    .post(endpoint)
    .send({
      donationId: "D1",

      volunteerId: "V1",

      ngoId: "N1",

      quantity: 1,
    })
    .expect(400);
});

test("returns 404 for nonexistent resources", async () => {
  await request(app)
    .post(endpoint)
    .send({
      donationId: "unknown",

      volunteerId: "unknown",

      ngoId: "unknown",
    })
    .expect(404);
});

test("returns 409 for duplicate assignments", async () => {
  const input = await setupResources();

  await request(app)
    .post(endpoint)
    .send(input)
    .expect(201);

  await request(app)
    .post(endpoint)
    .send(input)
    .expect(409);
});

test("retrieves assignment by ID", async () => {
  const input = await setupResources();

  const created = await request(app)
    .post(endpoint)
    .send(input)
    .expect(201);

  const id = created.body.data.id;

  const response = await request(app)
    .get(`${endpoint}/${id}`)
    .expect(200);

  assert.equal(response.body.data.id, id);

  assert.equal(
    response.body.data.donationId,
    input.donationId,
  );
});

test("returns 404 for unknown assignment", async () => {
  await request(app)
    .get(`${endpoint}/unknown`)
    .expect(404);
});

test("retrieves assignment list", async () => {
  const input = await setupResources();

  const created = await request(app)
    .post(endpoint)
    .send(input)
    .expect(201);

  const response = await request(app)
    .get(endpoint)
    .expect(200);

  assert.ok(
    response.body.data.some(
      (assignment: { id: string }) =>
        assignment.id === created.body.data.id,
    ),
  );
});

test("assignment updates all three resource APIs", async () => {
  const input = await setupResources();

  await request(app)
    .post(endpoint)
    .send(input)
    .expect(201);

  const [donation, volunteer, ngo] =
    await Promise.all([
      request(app)
        .get(
          `/api/v1/donations/${input.donationId}`,
        )
        .expect(200),

      request(app)
        .get(
          `/api/v1/volunteers/${input.volunteerId}`,
        )
        .expect(200),

      request(app)
        .get(`/api/v1/ngos/${input.ngoId}`)
        .expect(200),
    ]);

  assert.equal(
    donation.body.data.status,
    "ASSIGNED",
  );

  assert.equal(
    volunteer.body.data.status,
    "ASSIGNED",
  );

  assert.equal(
    ngo.body.data.reservedCapacity,
    150,
  );

  assert.equal(
    ngo.body.data.remainingCapacity,
    350,
  );
});

test("competing HTTP requests produce one winner", async () => {
  const input = await setupResources();

  const responses = await Promise.all([
    request(app)
      .post(endpoint)
      .send(input),

    request(app)
      .post(endpoint)
      .send(input),
  ]);

  const statuses = responses
    .map((response) => response.status)
    .sort((a, b) => a - b);

  assert.deepEqual(statuses, [201, 409]);

  const ngo = await request(app)
    .get(`/api/v1/ngos/${input.ngoId}`)
    .expect(200);

  assert.equal(
    ngo.body.data.reservedCapacity,
    150,
  );
});

test("assigned donation becomes ineligible for recommendations", async () => {
  const input = await setupResources();

  await request(app)
    .post(endpoint)
    .send(input)
    .expect(201);

  const response = await request(app)
    .get(
      `/api/v1/donations/${input.donationId}/recommendations`,
    )
    .expect(200);

  assert.equal(
    response.body.data.outcome,
    "DONATION_INELIGIBLE",
  );
});

test("HTTP retry returns original assignment", async () => {
  const input = await setupResources();

  const key = "http-assignment-retry-001";

  const first = await request(app)
    .post(endpoint)
    .set("Idempotency-Key", key)
    .send(input)
    .expect(201);

  const second = await request(app)
    .post(endpoint)
    .set("Idempotency-Key", key)
    .send(input)
    .expect(201);

  assert.deepEqual(
    first.body,
    second.body,
  );

  const ngo = await request(app)
    .get(`/api/v1/ngos/${input.ngoId}`)
    .expect(200);

  assert.equal(
    ngo.body.data.reservedCapacity,
    150,
  );
});

test("HTTP rejects conflicting request with reused key", async () => {
  const input = await setupResources();

  const key = "http-assignment-conflict-001";

  await request(app)
    .post(endpoint)
    .set("Idempotency-Key", key)
    .send(input)
    .expect(201);

  await request(app)
    .post(endpoint)
    .set("Idempotency-Key", key)
    .send({
      ...input,
      volunteerId: "different-volunteer",
    })
    .expect(409);
});

test("HTTP rejects malformed idempotency key", async () => {
  const input = await setupResources();

  await request(app)
    .post(endpoint)
    .set("Idempotency-Key", "abc")
    .send(input)
    .expect(400);
});

test("concurrent HTTP retries return one assignment ID", async () => {
  const input = await setupResources();

  const key = "http-concurrent-retry-001";

  const responses = await Promise.all(
    Array.from(
      { length: 10 },

      () =>
        request(app)
          .post(endpoint)
          .set("Idempotency-Key", key)
          .send(input),
    ),
  );

  for (const response of responses) {
    assert.equal(response.status, 201);
  }

  const ids = new Set(
    responses.map(
      (response) => response.body.data.id,
    ),
  );

  assert.equal(ids.size, 1);

  const ngo = await request(app)
    .get(`/api/v1/ngos/${input.ngoId}`)
    .expect(200);

  assert.equal(
    ngo.body.data.reservedCapacity,
    150,
  );
});