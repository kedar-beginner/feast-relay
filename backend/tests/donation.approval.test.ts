import test from "node:test";
import assert from "node:assert/strict";

import request from "supertest";

import app from "../src/app.js";

import {
  InMemoryDonationRepository,
} from "../src/modules/donations/donation.repository.js";

import {
  DonationService,
} from "../src/modules/donations/donation.service.js";

import type {
  Donation,
} from "../src/modules/donations/donation.types.js";

const endpoint = "/api/v1/donations";

function createDonationPayload() {
  const now = Date.now();

  return {
    donorName: "Grand Wedding Hall",

    foodName: "Vegetable Pulao",

    quantity: 150,

    foodType: "VEG" as const,

    pickupAddress:
      "Pan Bazaar, Guwahati, Assam",

    latitude: 26.185,

    longitude: 91.746,

    pickupAvailableAt:
      new Date(now + 10 * 60_000).toISOString(),

    deliveryDeadline:
      new Date(now + 120 * 60_000).toISOString(),
  };
}

async function registerDonation(): Promise<string> {
  const response = await request(app)
    .post(endpoint)
    .send(createDonationPayload())
    .expect(201);

  return response.body.data.id;
}

test("approves a pending donation", async () => {
  const id = await registerDonation();

  const response = await request(app)
    .patch(`${endpoint}/${id}/approve`);

  assert.equal(response.status, 200);

  assert.equal(
    response.body.data.status,
    "AVAILABLE",
  );
});

test("rejects a pending donation", async () => {
  const id = await registerDonation();

  const response = await request(app)
    .patch(`${endpoint}/${id}/reject`);

  assert.equal(response.status, 200);

  assert.equal(
    response.body.data.status,
    "REJECTED",
  );
});

test("prevents duplicate approval", async () => {
  const id = await registerDonation();

  await request(app)
    .patch(`${endpoint}/${id}/approve`)
    .expect(200);

  await request(app)
    .patch(`${endpoint}/${id}/approve`)
    .expect(409);
});

test("prevents approval after rejection", async () => {
  const id = await registerDonation();

  await request(app)
    .patch(`${endpoint}/${id}/reject`)
    .expect(200);

  await request(app)
    .patch(`${endpoint}/${id}/approve`)
    .expect(409);
});

test("prevents rejection after approval", async () => {
  const id = await registerDonation();

  await request(app)
    .patch(`${endpoint}/${id}/approve`)
    .expect(200);

  await request(app)
    .patch(`${endpoint}/${id}/reject`)
    .expect(409);
});

test("returns 404 for unknown donation approval", async () => {
  await request(app)
    .patch(`${endpoint}/unknown-id/approve`)
    .expect(404);
});

test("returns 404 for unknown donation rejection", async () => {
  await request(app)
    .patch(`${endpoint}/unknown-id/reject`)
    .expect(404);
});

test("excludes pending donations from availability", async () => {
  const id = await registerDonation();

  const response = await request(app)
    .get(`${endpoint}?available=true`)
    .expect(200);

  assert.equal(
    response.body.data.some(
      (donation: { id: string }) =>
        donation.id === id,
    ),
    false,
  );
});

test("includes approved donations in availability", async () => {
  const id = await registerDonation();

  await request(app)
    .patch(`${endpoint}/${id}/approve`)
    .expect(200);

  const response = await request(app)
    .get(`${endpoint}?available=true`)
    .expect(200);

  assert.equal(
    response.body.data.some(
      (donation: { id: string }) =>
        donation.id === id,
    ),
    true,
  );
});

test("excludes rejected donations from availability", async () => {
  const id = await registerDonation();

  await request(app)
    .patch(`${endpoint}/${id}/reject`)
    .expect(200);

  const response = await request(app)
    .get(`${endpoint}?available=true`)
    .expect(200);

  assert.equal(
    response.body.data.some(
      (donation: { id: string }) =>
        donation.id === id,
    ),
    false,
  );
});

test("rejects invalid availability filter", async () => {
  await request(app)
    .get(`${endpoint}?available=invalid`)
    .expect(400);
});

test("only one competing approval or rejection succeeds", async () => {
  const id = await registerDonation();

  const results = await Promise.all([
    request(app)
      .patch(`${endpoint}/${id}/approve`),

    request(app)
      .patch(`${endpoint}/${id}/reject`),
  ]);

  const statuses = results
    .map((result) => result.status)
    .sort((a, b) => a - b);

  assert.deepEqual(statuses, [200, 409]);

  const stored = await request(app)
    .get(`${endpoint}/${id}`)
    .expect(200);

  const winner = results.find(
    (result) => result.status === 200,
  );

  assert.ok(winner);

  assert.equal(
    stored.body.data.status,
    winner.body.data.status,
  );
});

test("expired pending donation cannot be approved", async () => {
  const repository =
    new InMemoryDonationRepository();

  const service = new DonationService(repository);

  const expiredDonation: Donation = {
    ...createDonationPayload(),

    id: "expired-test-donation",

    status: "PENDING_APPROVAL",

    pickupAvailableAt:
      "2020-01-01T10:00:00.000Z",

    deliveryDeadline:
      "2020-01-01T11:00:00.000Z",

    createdAt:
      "2020-01-01T09:00:00.000Z",

    updatedAt:
      "2020-01-01T09:00:00.000Z",
  };

  await repository.create(expiredDonation);

  await assert.rejects(
    () => service.approveDonation(
      expiredDonation.id,
    ),
    /deadline has already passed/,
  );

  const stored = await repository.findById(
    expiredDonation.id,
  );

  assert.equal(stored?.status, "EXPIRED");
});