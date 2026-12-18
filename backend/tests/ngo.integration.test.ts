import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

import app from "../src/app.js";

const validNgo = {
  name: "Helping Hands Foundation",
  address: "Pan Bazaar, Guwahati, Assam",
  latitude: 26.185,
  longitude: 91.746,
  totalCapacity: 500,
  acceptedFoodTypes: ["VEG", "VEGAN"],
};

const endpoint = "/api/v1/ngos";

test("registers a valid NGO", async () => {
  const response = await request(app)
    .post(endpoint)
    .send(validNgo);

  assert.equal(response.status, 201);
  assert.equal(response.body.success, true);

  const ngo = response.body.data;

  assert.ok(ngo.id);
  assert.equal(ngo.status, "ACTIVE");
  assert.equal(ngo.totalCapacity, 500);
  assert.equal(ngo.reservedCapacity, 0);
  assert.equal(ngo.receivedQuantity, 0);
  assert.equal(ngo.remainingCapacity, 500);
});

test("rejects zero capacity", async () => {
  const response = await request(app)
    .post(endpoint)
    .send({
      ...validNgo,
      totalCapacity: 0,
    });

  assert.equal(response.status, 400);
});

test("rejects negative capacity", async () => {
  const response = await request(app)
    .post(endpoint)
    .send({
      ...validNgo,
      totalCapacity: -100,
    });

  assert.equal(response.status, 400);
});

test("rejects invalid coordinates", async () => {
  const response = await request(app)
    .post(endpoint)
    .send({
      ...validNgo,
      latitude: 120,
    });

  assert.equal(response.status, 400);
});

test("rejects empty food types", async () => {
  const response = await request(app)
    .post(endpoint)
    .send({
      ...validNgo,
      acceptedFoodTypes: [],
    });

  assert.equal(response.status, 400);
});

test("rejects duplicate food types", async () => {
  const response = await request(app)
    .post(endpoint)
    .send({
      ...validNgo,
      acceptedFoodTypes: ["VEG", "VEG"],
    });

  assert.equal(response.status, 400);
});

test("rejects unsupported food types", async () => {
  const response = await request(app)
    .post(endpoint)
    .send({
      ...validNgo,
      acceptedFoodTypes: ["UNKNOWN"],
    });

  assert.equal(response.status, 400);
});

test("rejects client-controlled capacity counters", async () => {
  const response = await request(app)
    .post(endpoint)
    .send({
      ...validNgo,
      reservedCapacity: 300,
      receivedQuantity: 100,
    });

  assert.equal(response.status, 400);
});

test("retrieves registered NGOs", async () => {
  const created = await request(app)
    .post(endpoint)
    .send(validNgo);

  const response = await request(app).get(endpoint);

  assert.equal(response.status, 200);
  assert.ok(Array.isArray(response.body.data));

  assert.ok(
    response.body.data.some(
      (ngo: { id: string }) =>
        ngo.id === created.body.data.id,
    ),
  );
});

test("retrieves an NGO by ID", async () => {
  const created = await request(app)
    .post(endpoint)
    .send(validNgo);

  const id = created.body.data.id;

  const response = await request(app)
    .get(`${endpoint}/${id}`);

  assert.equal(response.status, 200);
  assert.equal(response.body.data.id, id);
});

test("returns 404 for unknown NGO", async () => {
  const response = await request(app)
    .get(`${endpoint}/unknown-id`);

  assert.equal(response.status, 404);
});

test("deactivates an NGO", async () => {
  const created = await request(app)
    .post(endpoint)
    .send(validNgo);

  const id = created.body.data.id;

  const response = await request(app)
    .patch(`${endpoint}/${id}/status`)
    .send({ status: "INACTIVE" });

  assert.equal(response.status, 200);
  assert.equal(response.body.data.status, "INACTIVE");
});

test("rejects invalid NGO status", async () => {
  const created = await request(app)
    .post(endpoint)
    .send(validNgo);

  const id = created.body.data.id;

  const response = await request(app)
    .patch(`${endpoint}/${id}/status`)
    .send({ status: "BUSY" });

  assert.equal(response.status, 400);
});

test("excludes inactive NGOs from availability", async () => {
  const created = await request(app)
    .post(endpoint)
    .send(validNgo);

  const id = created.body.data.id;

  await request(app)
    .patch(`${endpoint}/${id}/status`)
    .send({ status: "INACTIVE" })
    .expect(200);

  const response = await request(app)
    .get(`${endpoint}?available=true`);

  assert.equal(response.status, 200);

  assert.equal(
    response.body.data.some(
      (ngo: { id: string }) => ngo.id === id,
    ),
    false,
  );
});

test("rejects invalid availability query", async () => {
  const response = await request(app)
    .get(`${endpoint}?available=hello`);

  assert.equal(response.status, 400);
});