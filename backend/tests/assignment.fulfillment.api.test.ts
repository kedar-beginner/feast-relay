import test from "node:test";

import type {
  TestContext,
} from "node:test";

import assert from "node:assert/strict";

import request from "supertest";

import app from "../src/app.js";

import {
  createRescueScenario,
} from "./helpers/rescue-scenario.js";

const BASE = "/api/v1/assignments";

function enableClock(t: TestContext) {
  t.mock.timers.enable({
    apis: ["Date"],

    now: Date.parse(
      "2026-12-19T12:00:00.000Z",
    ),
  });
}

async function accept(
  assignmentId: string,
) {
  return request(app)
    .patch(`${BASE}/${assignmentId}/accept`)
    .send({
      expectedVersion: 1,
    })
    .expect(200);
}

async function pickup(
  assignmentId: string,
) {
  return request(app)
    .patch(`${BASE}/${assignmentId}/pickup`)
    .send({
      expectedVersion: 2,
    })
    .expect(200);
}

async function startTransit(
  assignmentId: string,
) {
  return request(app)
    .patch(
      `${BASE}/${assignmentId}/start-transit`,
    )
    .send({
      expectedVersion: 3,
    })
    .expect(200);
}

async function prepareTransit(
  t: TestContext,
) {
  const resources =
    await createRescueScenario();

  await accept(resources.assignmentId);

  t.mock.timers.tick(12 * 60_000);

  await pickup(resources.assignmentId);

  t.mock.timers.tick(3 * 60_000);

  await startTransit(resources.assignmentId);

  return resources;
}

test("HTTP allows pickup after food availability", async (t) => {
  enableClock(t);

  const { assignmentId } =
    await createRescueScenario();

  await accept(assignmentId);

  t.mock.timers.tick(12 * 60_000);

  const response = await pickup(assignmentId);

  assert.equal(
    response.body.data.status,
    "PICKED_UP",
  );

  assert.equal(response.body.data.version, 3);
});

test("HTTP rejects premature pickup", async (t) => {
  enableClock(t);

  const { assignmentId } =
    await createRescueScenario();

  await accept(assignmentId);

  await request(app)
    .patch(`${BASE}/${assignmentId}/pickup`)
    .send({
      expectedVersion: 2,
    })
    .expect(409);
});

test("HTTP rejects pickup before acceptance", async (t) => {
  enableClock(t);

  const { assignmentId } =
    await createRescueScenario();

  await request(app)
    .patch(`${BASE}/${assignmentId}/pickup`)
    .send({
      expectedVersion: 1,
    })
    .expect(409);
});

test("HTTP allows transportation after pickup", async (t) => {
  enableClock(t);

  const { assignmentId } =
    await createRescueScenario();

  await accept(assignmentId);

  t.mock.timers.tick(12 * 60_000);

  await pickup(assignmentId);

  const response =
    await startTransit(assignmentId);

  assert.equal(
    response.body.data.status,
    "IN_TRANSIT",
  );

  assert.equal(response.body.data.version, 4);
});

test("HTTP prevents delivery before pickup", async (t) => {
  enableClock(t);

  const { assignmentId } =
    await createRescueScenario();

  await accept(assignmentId);

  await request(app)
    .patch(`${BASE}/${assignmentId}/deliver`)
    .send({
      expectedVersion: 2,
    })
    .expect(409);
});

test("HTTP completes delivery successfully", async (t) => {
  enableClock(t);

  const { assignmentId } =
    await prepareTransit(t);

  t.mock.timers.tick(20 * 60_000);

  const response = await request(app)
    .patch(`${BASE}/${assignmentId}/deliver`)
    .send({
      expectedVersion: 4,
    })
    .expect(200);

  assert.equal(
    response.body.data.status,
    "DELIVERED",
  );

  assert.equal(response.body.data.version, 5);

  assert.equal(
    response.body.data.performance
      .actualDurationMinutes,
    35,
  );

  assert.equal(
    response.body.data.performance
      .deliveredOnTime,
    true,
  );
});

test("HTTP rejects duplicate delivery", async (t) => {
  enableClock(t);

  const { assignmentId, ngoId } =
    await prepareTransit(t);

  await request(app)
    .patch(`${BASE}/${assignmentId}/deliver`)
    .send({
      expectedVersion: 4,
    })
    .expect(200);

  await request(app)
    .patch(`${BASE}/${assignmentId}/deliver`)
    .send({
      expectedVersion: 5,
    })
    .expect(409);

  const ngo = await request(app)
    .get(`/api/v1/ngos/${ngoId}`)
    .expect(200);

  assert.equal(
    ngo.body.data.receivedQuantity,
    150,
  );
});

test("HTTP reports transportation disruption", async (t) => {
  enableClock(t);

  const { assignmentId } =
    await prepareTransit(t);

  const response = await request(app)
    .patch(
      `${BASE}/${assignmentId}/report-exception`,
    )
    .send({
      expectedVersion: 4,

      reasonCode: "VEHICLE_BREAKDOWN",
    })
    .expect(200);

  assert.equal(
    response.body.data.status,
    "EXCEPTION",
  );

  assert.equal(response.body.data.version, 5);
});

test("HTTP rejects exception without reason", async (t) => {
  enableClock(t);

  const { assignmentId } =
    await prepareTransit(t);

  await request(app)
    .patch(
      `${BASE}/${assignmentId}/report-exception`,
    )
    .send({
      expectedVersion: 4,
    })
    .expect(400);
});

test("HTTP resumes transportation after disruption", async (t) => {
  enableClock(t);

  const { assignmentId } =
    await prepareTransit(t);

  await request(app)
    .patch(
      `${BASE}/${assignmentId}/report-exception`,
    )
    .send({
      expectedVersion: 4,

      reasonCode: "TRAFFIC_DISRUPTION",
    })
    .expect(200);

  const response = await request(app)
    .patch(
      `${BASE}/${assignmentId}/resume-transit`,
    )
    .send({
      expectedVersion: 5,
    })
    .expect(200);

  assert.equal(
    response.body.data.status,
    "IN_TRANSIT",
  );

  assert.equal(response.body.data.version, 6);
});

test("HTTP rejects resume without exception", async (t) => {
  enableClock(t);

  const { assignmentId } =
    await prepareTransit(t);

  await request(app)
    .patch(
      `${BASE}/${assignmentId}/resume-transit`,
    )
    .send({
      expectedVersion: 4,
    })
    .expect(409);
});

test("HTTP rejects stale version", async (t) => {
  enableClock(t);

  const { assignmentId } =
    await prepareTransit(t);

  await request(app)
    .patch(`${BASE}/${assignmentId}/deliver`)
    .send({
      expectedVersion: 2,
    })
    .expect(409);
});

test("HTTP rejects client-controlled delivery timestamp", async (t) => {
  enableClock(t);

  const { assignmentId } =
    await prepareTransit(t);

  await request(app)
    .patch(`${BASE}/${assignmentId}/deliver`)
    .send({
      expectedVersion: 4,

      deliveredAt:
        "2026-12-19T12:01:00.000Z",
    })
    .expect(400);
});

test("HTTP handles concurrent delivery requests", async (t) => {
  enableClock(t);

  const { assignmentId, ngoId } =
    await prepareTransit(t);

  const responses = await Promise.all([
    request(app)
      .patch(`${BASE}/${assignmentId}/deliver`)
      .send({
        expectedVersion: 4,
      }),

    request(app)
      .patch(`${BASE}/${assignmentId}/deliver`)
      .send({
        expectedVersion: 4,
      }),
  ]);

  const statuses = responses
    .map((response) => response.status)
    .sort((a, b) => a - b);

  assert.deepEqual(statuses, [200, 409]);

  const ngo = await request(app)
    .get(`/api/v1/ngos/${ngoId}`)
    .expect(200);

  assert.equal(
    ngo.body.data.receivedQuantity,
    150,
  );

  assert.equal(
    ngo.body.data.reservedCapacity,
    0,
  );
});