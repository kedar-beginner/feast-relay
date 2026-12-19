import test from "node:test";

import assert from "node:assert/strict";

import {
  InMemoryDatabase,
} from "../src/database/in-memory.database.js";

import {
  InMemoryAssignmentRepository,
} from "../src/modules/assignments/assignment.repository.js";

import {
  AssignmentService,
} from "../src/modules/assignments/assignment.service.js";

import {
  createAssignmentFingerprint,
  validateIdempotencyKey,
} from "../src/modules/assignments/assignment.idempotency.js";

const now =
  "2026-12-19T12:00:00.000Z";

const input = {
  donationId: "D1",

  volunteerId: "V1",

  ngoId: "N1",
};

const key =
  "assignment-request-0001";

function setup() {
  const database = new InMemoryDatabase();

  database.tables.donations.set("D1", {
    id: "D1",

    donorName: "Grand Wedding Hall",

    foodName: "Vegetable Pulao",

    quantity: 150,

    foodType: "VEG",

    pickupAddress: "Pan Bazaar, Guwahati",

    latitude: 26.185,

    longitude: 91.746,

    pickupAvailableAt:
      "2026-12-19T12:10:00.000Z",

    deliveryDeadline:
      "2026-12-19T14:00:00.000Z",

    status: "AVAILABLE",

    createdAt: now,

    updatedAt: now,
  });

  database.tables.volunteers.set("V1", {
    id: "V1",

    name: "Demo Volunteer",

    phone: "9000000001",

    vehicleType: "BIKE",

    capacity: 200,

    latitude: 26.182,

    longitude: 91.75,

    status: "AVAILABLE",

    createdAt: now,

    updatedAt: now,
  });

  database.tables.ngos.set("N1", {
    id: "N1",

    name: "Helping Hands",

    address: "Guwahati, Assam",

    latitude: 26.175,

    longitude: 91.72,

    totalCapacity: 500,

    reservedCapacity: 100,

    receivedQuantity: 100,

    acceptedFoodTypes: ["VEG"],

    status: "ACTIVE",

    createdAt: now,

    updatedAt: now,
  });

  const repository =
    new InMemoryAssignmentRepository(
      database,
    );

  const service = new AssignmentService(
    repository,

    () => now,
  );

  return {
    database,
    repository,
    service,
  };
}

test("accepts valid idempotency key", () => {
  assert.equal(
    validateIdempotencyKey(key),
    key,
  );
});

test("rejects short idempotency key", () => {
  assert.throws(
    () => validateIdempotencyKey("abc"),

    /Invalid idempotency key/,
  );
});

test("rejects excessively long key", () => {
  assert.throws(
    () =>
      validateIdempotencyKey(
        "a".repeat(129),
      ),

    /Invalid idempotency key/,
  );
});

test("rejects key containing spaces", () => {
  assert.throws(
    () =>
      validateIdempotencyKey(
        "invalid request key",
      ),

    /Invalid idempotency key/,
  );
});

test("fingerprint is independent of property order", () => {
  const first =
    createAssignmentFingerprint(input);

  const second =
    createAssignmentFingerprint({
      ngoId: "N1",
      volunteerId: "V1",
      donationId: "D1",
    });

  assert.equal(first, second);
});

test("different volunteers produce different fingerprints", () => {
  const first =
    createAssignmentFingerprint(input);

  const second =
    createAssignmentFingerprint({
      ...input,
      volunteerId: "V2",
    });

  assert.notEqual(first, second);
});

test("stores idempotency record on success", async () => {
  const { database, service } = setup();

  const assignment =
    await service.createAssignment(
      input,
      key,
    );

  const record =
    database.tables.assignmentIdempotency
      .get(key);

  assert.ok(record);

  assert.equal(
    record.assignmentId,
    assignment.id,
  );

  assert.deepEqual(
    record.response,
    assignment,
  );
});

test("repeated identical requests return original response", async () => {
  const { service } = setup();

  const first =
    await service.createAssignment(
      input,
      key,
    );

  const second =
    await service.createAssignment(
      input,
      key,
    );

  assert.deepEqual(first, second);
});

test("retry creates only one assignment", async () => {
  const { database, service } = setup();

  for (let i = 0; i < 10; i++) {
    await service.createAssignment(
      input,
      key,
    );
  }

  assert.equal(
    database.tables.assignments.size,
    1,
  );

  assert.equal(
    database.tables.assignmentIdempotency.size,
    1,
  );
});

test("retry reserves NGO capacity exactly once", async () => {
  const { database, service } = setup();

  for (let i = 0; i < 10; i++) {
    await service.createAssignment(
      input,
      key,
    );
  }

  const ngo = database.tables.ngos.get("N1");

  assert.equal(ngo?.reservedCapacity, 250);

  assert.equal(ngo?.receivedQuantity, 100);
});

test("retry does not create another database revision", async () => {
  const { database, service } = setup();

  await service.createAssignment(input, key);

  const originalRevision =
    database.currentRevision;

  await service.createAssignment(input, key);

  assert.equal(
    database.currentRevision,
    originalRevision,
  );
});

test("same key with different donation returns conflict", async () => {
  const { service } = setup();

  await service.createAssignment(input, key);

  await assert.rejects(
    () =>
      service.createAssignment(
        {
          ...input,

          donationId: "D2",
        },
        key,
      ),

    /different request/,
  );
});

test("same key with different volunteer returns conflict", async () => {
  const { service } = setup();

  await service.createAssignment(input, key);

  await assert.rejects(
    () =>
      service.createAssignment(
        {
          ...input,

          volunteerId: "V2",
        },
        key,
      ),

    /different request/,
  );
});

test("same key with different NGO returns conflict", async () => {
  const { service } = setup();

  await service.createAssignment(input, key);

  await assert.rejects(
    () =>
      service.createAssignment(
        {
          ...input,

          ngoId: "N2",
        },
        key,
      ),

    /different request/,
  );
});

test("different key cannot bypass resource protection", async () => {
  const { database, service } = setup();

  await service.createAssignment(input, key);

  await assert.rejects(
    () =>
      service.createAssignment(
        input,
        "assignment-request-0002",
      ),

    /Donation is no longer available/,
  );

  assert.equal(
    database.tables.assignments.size,
    1,
  );

  assert.equal(
    database.tables.assignmentIdempotency.size,
    1,
  );
});

test("failed request does not consume idempotency key", async () => {
  const { database, service } = setup();

  await assert.rejects(
    () =>
      service.createAssignment(
        {
          ...input,

          donationId: "unknown",
        },
        key,
      ),

    /Donation not found/,
  );

  assert.equal(
    database.tables.assignmentIdempotency.size,
    0,
  );

  const assignment =
    await service.createAssignment(
      input,
      key,
    );

  assert.ok(assignment.id);
});

test("concurrent duplicate requests return same assignment", async () => {
  const { database, service } = setup();

  const results = await Promise.all(
    Array.from(
      { length: 20 },

      () =>
        service.createAssignment(
          input,
          key,
        ),
    ),
  );

  const assignmentIds = new Set(
    results.map((result) => result.id),
  );

  assert.equal(assignmentIds.size, 1);

  assert.equal(
    database.tables.assignments.size,
    1,
  );

  assert.equal(
    database.tables.ngos.get("N1")
      ?.reservedCapacity,
    250,
  );
});

test("concurrent different keys cannot double book", async () => {
  const { database, service } = setup();

  const results = await Promise.allSettled([
    service.createAssignment(
      input,
      "assignment-key-0001",
    ),

    service.createAssignment(
      input,
      "assignment-key-0002",
    ),
  ]);

  assert.equal(
    results.filter(
      (result) =>
        result.status === "fulfilled",
    ).length,
    1,
  );

  assert.equal(
    results.filter(
      (result) =>
        result.status === "rejected",
    ).length,
    1,
  );

  assert.equal(
    database.tables.assignments.size,
    1,
  );
});

test("stored response remains original after assignment changes", async () => {
  const { database, service } = setup();

  const original =
    await service.createAssignment(
      input,
      key,
    );

  database.transaction((draft) => {
    const stored =
      draft.assignments.get(original.id);

    assert.ok(stored);

    draft.assignments.set(original.id, {
      ...stored,

      status: "ACCEPTED",

      version: 2,
    });
  });

  const replay =
    await service.createAssignment(
      input,
      key,
    );

  assert.equal(replay.status, "ASSIGNED");

  assert.equal(replay.version, 1);

  assert.deepEqual(replay, original);

  assert.equal(
    database.tables.assignments.get(
      original.id,
    )?.status,

    "ACCEPTED",
  );
});

test("requests without a key preserve previous behavior", async () => {
  const { database, service } = setup();

  await service.createAssignment(input);

  await assert.rejects(
    () =>
      service.createAssignment(input),

    /Donation is no longer available/,
  );

  assert.equal(
    database.tables.assignmentIdempotency.size,
    0,
  );
});

