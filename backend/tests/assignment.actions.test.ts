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

function setup() {
  const database = new InMemoryDatabase();

  let currentTime =
    "2026-12-19T12:00:00.000Z";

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

    createdAt: currentTime,

    updatedAt: currentTime,
  });

  database.tables.volunteers.set("V1", {
    id: "V1",

    name: "Test Volunteer",

    phone: "9000000001",

    vehicleType: "BIKE",

    capacity: 200,

    latitude: 26.182,

    longitude: 91.75,

    status: "AVAILABLE",

    createdAt: currentTime,

    updatedAt: currentTime,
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

    createdAt: currentTime,

    updatedAt: currentTime,
  });

  const repository =
    new InMemoryAssignmentRepository(
      database,
    );

  const service = new AssignmentService(
    repository,

    () => currentTime,
  );

  function setTime(timestamp: string) {
    currentTime = timestamp;
  }

  async function createAssignment() {
    return service.createAssignment({
      donationId: "D1",

      volunteerId: "V1",

      ngoId: "N1",
    });
  }

  return {
    database,
    service,
    setTime,
    createAssignment,
  };
}

test("volunteer can accept assignment", async () => {
  const {
    service,
    createAssignment,
  } = setup();

  const assignment = await createAssignment();

  const accepted = await service.acceptAssignment(
    assignment.id,
    {
      expectedVersion: 1,
    },
  );

  assert.equal(accepted.status, "ACCEPTED");

  assert.equal(accepted.version, 2);

  assert.equal(accepted.history.length, 2);
});

test("acceptance updates donation status", async () => {
  const {
    database,
    service,
    createAssignment,
  } = setup();

  const assignment = await createAssignment();

  await service.acceptAssignment(
    assignment.id,
    {
      expectedVersion: 1,
    },
  );

  assert.equal(
    database.tables.donations.get("D1")?.status,
    "ACCEPTED",
  );
});

test("acceptance preserves existing reservations", async () => {
  const {
    database,
    service,
    createAssignment,
  } = setup();

  const assignment = await createAssignment();

  await service.acceptAssignment(
    assignment.id,
    {
      expectedVersion: 1,
    },
  );

  assert.equal(
    database.tables.ngos.get("N1")
      ?.reservedCapacity,
    250,
  );

  assert.equal(
    database.tables.volunteers.get("V1")
      ?.status,
    "ASSIGNED",
  );
});

test("rejects stale assignment version", async () => {
  const {
    service,
    createAssignment,
  } = setup();

  const assignment = await createAssignment();

  await assert.rejects(
    () =>
      service.acceptAssignment(
        assignment.id,
        {
          expectedVersion: 5,
        },
      ),

    /version conflict/,
  );
});

test("rejects duplicate acceptance", async () => {
  const {
    service,
    createAssignment,
  } = setup();

  const assignment = await createAssignment();

  await service.acceptAssignment(
    assignment.id,
    {
      expectedVersion: 1,
    },
  );

  await assert.rejects(
    () =>
      service.acceptAssignment(
        assignment.id,
        {
          expectedVersion: 2,
        },
      ),

    /Invalid assignment transition/,
  );
});

test("rejection releases all reserved resources", async () => {
  const {
    database,
    service,
    createAssignment,
  } = setup();

  const assignment = await createAssignment();

  const rejected = await service.rejectAssignment(
    assignment.id,
    {
      expectedVersion: 1,

      reasonCode: "VOLUNTEER_DECLINED",
    },
  );

  assert.equal(rejected.status, "REJECTED");

  assert.equal(
    database.tables.donations.get("D1")?.status,
    "AVAILABLE",
  );

  assert.equal(
    database.tables.volunteers.get("V1")?.status,
    "AVAILABLE",
  );

  assert.equal(
    database.tables.ngos.get("N1")
      ?.reservedCapacity,
    100,
  );
});

test("rejection preserves original received quantity", async () => {
  const {
    database,
    service,
    createAssignment,
  } = setup();

  const assignment = await createAssignment();

  await service.rejectAssignment(
    assignment.id,
    {
      expectedVersion: 1,

      reasonCode: "VOLUNTEER_DECLINED",
    },
  );

  assert.equal(
    database.tables.ngos.get("N1")
      ?.receivedQuantity,
    100,
  );
});

test("duplicate rejection cannot release capacity twice", async () => {
  const {
    database,
    service,
    createAssignment,
  } = setup();

  const assignment = await createAssignment();

  await service.rejectAssignment(
    assignment.id,
    {
      expectedVersion: 1,

      reasonCode: "VOLUNTEER_DECLINED",
    },
  );

  const before = database.snapshot();

  await assert.rejects(
    () =>
      service.rejectAssignment(
        assignment.id,
        {
          expectedVersion: 2,

          reasonCode: "VOLUNTEER_DECLINED",
        },
      ),
  );

  assert.deepEqual(
    database.snapshot(),
    before,
  );
});

test("allows cancellation after acceptance", async () => {
  const {
    database,
    service,
    createAssignment,
  } = setup();

  const assignment = await createAssignment();

  await service.acceptAssignment(
    assignment.id,
    {
      expectedVersion: 1,
    },
  );

  const cancelled =
    await service.cancelAssignment(
      assignment.id,
      {
        expectedVersion: 2,

        reasonCode: "COORDINATOR_CANCELLED",
      },
    );

  assert.equal(cancelled.status, "CANCELLED");

  assert.equal(cancelled.version, 3);

  assert.equal(cancelled.history.length, 3);

  assert.equal(
    database.tables.donations.get("D1")?.status,
    "AVAILABLE",
  );

  assert.equal(
    database.tables.ngos.get("N1")
      ?.reservedCapacity,
    100,
  );
});

test("vehicle breakdown makes volunteer offline", async () => {
  const {
    database,
    service,
    createAssignment,
  } = setup();

  const assignment = await createAssignment();

  await service.cancelAssignment(
    assignment.id,
    {
      expectedVersion: 1,

      reasonCode: "VEHICLE_BREAKDOWN",
    },
  );

  assert.equal(
    database.tables.volunteers.get("V1")?.status,
    "OFFLINE",
  );
});

test("cancellation records the reason", async () => {
  const {
    service,
    createAssignment,
  } = setup();

  const assignment = await createAssignment();

  const cancelled =
    await service.cancelAssignment(
      assignment.id,
      {
        expectedVersion: 1,

        reasonCode: "TRAFFIC_DISRUPTION",
      },
    );

  const event = cancelled.history[1];

  assert.equal(
    event?.reasonCode,
    "TRAFFIC_DISRUPTION",
  );

  assert.equal(event?.actor, "COORDINATOR");
});

test("prevents acceptance after deadline", async () => {
  const {
    service,
    setTime,
    createAssignment,
  } = setup();

  const assignment = await createAssignment();

  setTime("2026-12-19T12:06:00.000Z");

  await assert.rejects(
    () =>
      service.acceptAssignment(
        assignment.id,
        {
          expectedVersion: 1,
        },
      ),

    /acceptance deadline has passed/,
  );
});

test("timeout processing ignores fresh assignments", async () => {
  const {
    service,
    createAssignment,
  } = setup();

  await createAssignment();

  const result =
    await service.processAcceptanceTimeouts();

  assert.equal(result.processedCount, 0);
});

test("timeout processing releases reservations", async () => {
  const {
    database,
    service,
    setTime,
    createAssignment,
  } = setup();

  const assignment = await createAssignment();

  setTime("2026-12-19T12:06:00.000Z");

  const result =
    await service.processAcceptanceTimeouts();

  assert.equal(result.processedCount, 1);

  assert.deepEqual(
    result.timedOutAssignmentIds,
    [assignment.id],
  );

  assert.equal(
    database.tables.assignments.get(
      assignment.id,
    )?.status,

    "TIMED_OUT",
  );

  assert.equal(
    database.tables.ngos.get("N1")
      ?.reservedCapacity,

    100,
  );

  assert.equal(
    database.tables.donations.get("D1")?.status,

    "AVAILABLE",
  );

  assert.equal(
    database.tables.volunteers.get("V1")?.status,

    "OFFLINE",
  );
});

test("repeated timeout processing releases resources once", async () => {
  const {
    database,
    service,
    setTime,
    createAssignment,
  } = setup();

  await createAssignment();

  setTime("2026-12-19T12:06:00.000Z");

  const first =
    await service.processAcceptanceTimeouts();

  const second =
    await service.processAcceptanceTimeouts();

  assert.equal(first.processedCount, 1);

  assert.equal(second.processedCount, 0);

  assert.equal(
    database.tables.ngos.get("N1")
      ?.reservedCapacity,

    100,
  );
});

test("accepted assignments cannot time out", async () => {
  const {
    service,
    setTime,
    createAssignment,
  } = setup();

  const assignment = await createAssignment();

  await service.acceptAssignment(
    assignment.id,
    {
      expectedVersion: 1,
    },
  );

  setTime("2026-12-19T12:30:00.000Z");

  const result =
    await service.processAcceptanceTimeouts();

  assert.equal(result.processedCount, 0);
});

test("expired donation is not returned to availability", async () => {
  const {
    database,
    service,
    setTime,
    createAssignment,
  } = setup();

  await createAssignment();

  setTime("2026-12-19T14:10:00.000Z");

  await service.processAcceptanceTimeouts();

  assert.equal(
    database.tables.donations.get("D1")?.status,
    "EXPIRED",
  );
});

test("competing acceptance and cancellation have one winner", async () => {
  const {
    service,
    createAssignment,
  } = setup();

  const assignment = await createAssignment();

  const results = await Promise.allSettled([
    service.acceptAssignment(
      assignment.id,
      {
        expectedVersion: 1,
      },
    ),

    service.cancelAssignment(
      assignment.id,
      {
        expectedVersion: 1,

        reasonCode: "COORDINATOR_CANCELLED",
      },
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
});

test("inconsistent NGO reservation rolls back operation", async () => {
  const {
    database,
    service,
    createAssignment,
  } = setup();

  const assignment = await createAssignment();

  const ngo = database.tables.ngos.get("N1");

  assert.ok(ngo);

  database.tables.ngos.set("N1", {
    ...ngo,

    reservedCapacity: 50,
  });

  const before = database.snapshot();

  await assert.rejects(
    () =>
      service.rejectAssignment(
        assignment.id,
        {
          expectedVersion: 1,

          reasonCode: "VOLUNTEER_DECLINED",
        },
      ),

    /Cannot release more than/,
  );

  assert.deepEqual(
    database.snapshot(),
    before,
  );
});

test("unknown assignment returns an error", async () => {
  const { service } = setup();

  await assert.rejects(
    () =>
      service.acceptAssignment(
        "unknown",
        {
          expectedVersion: 1,
        },
      ),

    /Assignment not found/,
  );
});

test("released resources support a new assignment", async () => {
  const {
    database,
    service,
    createAssignment,
  } = setup();

  const first = await createAssignment();

  await service.cancelAssignment(
    first.id,
    {
      expectedVersion: 1,

      reasonCode: "COORDINATOR_CANCELLED",
    },
  );

  const second = await createAssignment();

  assert.notEqual(first.id, second.id);

  assert.equal(second.status, "ASSIGNED");

  assert.equal(
    database.tables.assignments.size,
    2,
  );

  assert.equal(
    database.tables.ngos.get("N1")
      ?.reservedCapacity,

    250,
  );
});