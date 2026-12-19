import test from "node:test";

import assert from "node:assert/strict";

import request from "supertest";

import app from "../src/app.js";

const base = "/api/v1";

let sequence = 0;

async function createAssignment() {
  sequence++;

  const now = Date.now();

  const donation = await request(app)
    .post(`${base}/donations`)
    .send({
      donorName: "Test Wedding Hall",

      foodName: "Vegetable Pulao",

      quantity: 150,

      foodType: "VEG",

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

  const donationId = donation.body.data.id;

  await request(app)
    .patch(
      `${base}/donations/${donationId}/approve`,
    )
    .expect(200);

  const volunteer = await request(app)
    .post(`${base}/volunteers`)
    .send({
      name: "Demo Volunteer",

      phone: String(
        9000000000 + sequence,
      ),

      vehicleType: "BIKE",

      capacity: 200,

      latitude: 26.182,

      longitude: 91.75,
    })
    .expect(201);

  const volunteerId = volunteer.body.data.id;

  await request(app)
    .patch(
      `${base}/volunteers/${volunteerId}/availability`,
    )
    .send({
      status: "AVAILABLE",
    })
    .expect(200);

  const ngo = await request(app)
    .post(`${base}/ngos`)
    .send({
      name: "Helping Hands",

      address: "Guwahati, Assam",

      latitude: 26.175,

      longitude: 91.72,

      totalCapacity: 500,

      acceptedFoodTypes: ["VEG"],
    })
    .expect(201);

  const ngoId = ngo.body.data.id;

  const assignment = await request(app)
    .post(`${base}/assignments`)
    .send({
      donationId,
      volunteerId,
      ngoId,
    })
    .expect(201);

  return {
    assignmentId: assignment.body.data.id,
    donationId,
    volunteerId,
    ngoId,
  };
}

test("accepts assignment through HTTP", async () => {
  const { assignmentId } =
    await createAssignment();

  const response = await request(app)
    .patch(
      `${base}/assignments/${assignmentId}/accept`,
    )
    .send({
      expectedVersion: 1,
    })
    .expect(200);

  assert.equal(
    response.body.data.status,
    "ACCEPTED",
  );

  assert.equal(response.body.data.version, 2);
});

test("rejects assignment through HTTP", async () => {
  const { assignmentId } =
    await createAssignment();

  const response = await request(app)
    .patch(
      `${base}/assignments/${assignmentId}/reject`,
    )
    .send({
      expectedVersion: 1,

      reasonCode: "VOLUNTEER_DECLINED",
    })
    .expect(200);

  assert.equal(
    response.body.data.status,
    "REJECTED",
  );
});

test("cancels assignment through HTTP", async () => {
  const { assignmentId } =
    await createAssignment();

  const response = await request(app)
    .patch(
      `${base}/assignments/${assignmentId}/cancel`,
    )
    .send({
      expectedVersion: 1,

      reasonCode: "VEHICLE_BREAKDOWN",
    })
    .expect(200);

  assert.equal(
    response.body.data.status,
    "CANCELLED",
  );
});

test("rejects missing expectedVersion", async () => {
  const { assignmentId } =
    await createAssignment();

  await request(app)
    .patch(
      `${base}/assignments/${assignmentId}/accept`,
    )
    .send({})
    .expect(400);
});

test("rejects stale expectedVersion", async () => {
  const { assignmentId } =
    await createAssignment();

  await request(app)
    .patch(
      `${base}/assignments/${assignmentId}/accept`,
    )
    .send({
      expectedVersion: 10,
    })
    .expect(409);
});

test("rejects missing cancellation reason", async () => {
  const { assignmentId } =
    await createAssignment();

  await request(app)
    .patch(
      `${base}/assignments/${assignmentId}/cancel`,
    )
    .send({
      expectedVersion: 1,
    })
    .expect(400);
});

test("rejects invalid rejection reason", async () => {
  const { assignmentId } =
    await createAssignment();

  await request(app)
    .patch(
      `${base}/assignments/${assignmentId}/reject`,
    )
    .send({
      expectedVersion: 1,

      reasonCode: "INVALID_REASON",
    })
    .expect(400);
});

test("returns 404 for unknown assignment", async () => {
  await request(app)
    .patch(
      `${base}/assignments/unknown/accept`,
    )
    .send({
      expectedVersion: 1,
    })
    .expect(404);
});

test("rejection restores resource availability", async () => {
  const {
    assignmentId,
    donationId,
    volunteerId,
    ngoId,
  } = await createAssignment();

  await request(app)
    .patch(
      `${base}/assignments/${assignmentId}/reject`,
    )
    .send({
      expectedVersion: 1,

      reasonCode: "VOLUNTEER_DECLINED",
    })
    .expect(200);

  const [donation, volunteer, ngo] =
    await Promise.all([
      request(app)
        .get(`${base}/donations/${donationId}`)
        .expect(200),

      request(app)
        .get(`${base}/volunteers/${volunteerId}`)
        .expect(200),

      request(app)
        .get(`${base}/ngos/${ngoId}`)
        .expect(200),
    ]);

  assert.equal(
    donation.body.data.status,
    "AVAILABLE",
  );

  assert.equal(
    volunteer.body.data.status,
    "AVAILABLE",
  );

  assert.equal(
    ngo.body.data.reservedCapacity,
    0,
  );

  assert.equal(
    ngo.body.data.remainingCapacity,
    500,
  );
});

test("concurrent acceptance and rejection have one winner", async () => {
  const { assignmentId } =
    await createAssignment();

  const responses = await Promise.all([
    request(app)
      .patch(
        `${base}/assignments/${assignmentId}/accept`,
      )
      .send({
        expectedVersion: 1,
      }),

    request(app)
      .patch(
        `${base}/assignments/${assignmentId}/reject`,
      )
      .send({
        expectedVersion: 1,

        reasonCode: "VOLUNTEER_DECLINED",
      }),
  ]);

  const statuses = responses
    .map((response) => response.status)
    .sort((a, b) => a - b);

  assert.deepEqual(statuses, [200, 409]);
});

test("supports timeout processing endpoint", async () => {
  const response = await request(app)
    .post(
      `${base}/assignments/process-timeouts`,
    )
    .expect(200);

  assert.equal(response.body.success, true);

  assert.equal(
    typeof response.body.data.processedCount,
    "number",
  );

  assert.ok(
    Array.isArray(
      response.body.data.timedOutAssignmentIds,
    ),
  );
});