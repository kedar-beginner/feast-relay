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
  calculateDeliveryPerformance,
} from "../src/modules/assignments/assignment.performance.js";

async function setup() {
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
      "2026-12-19T13:00:00.000Z",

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

  const assignment =
    await service.createAssignment({
      donationId: "D1",

      volunteerId: "V1",

      ngoId: "N1",
    });

  const id = assignment.id;

  function setTime(time: string) {
    currentTime = time;
  }

  async function accept() {
    setTime("2026-12-19T12:02:00.000Z");

    return service.acceptAssignment(id, {
      expectedVersion: 1,
    });
  }

  async function pickup() {
    await accept();

    setTime("2026-12-19T12:12:00.000Z");

    return service.fulfillAssignment(id, {
      action: "PICKUP",

      input: {
        expectedVersion: 2,
      },
    });
  }

  async function startTransit() {
    await pickup();

    setTime("2026-12-19T12:15:00.000Z");

    return service.fulfillAssignment(id, {
      action: "START_TRANSIT",

      input: {
        expectedVersion: 3,
      },
    });
  }

  async function deliver(
    deliveredAt =
      "2026-12-19T12:35:00.000Z",
  ) {
    await startTransit();

    setTime(deliveredAt);

    return service.fulfillAssignment(id, {
      action: "DELIVER",

      input: {
        expectedVersion: 4,
      },
    });
  }

  return {
    id,
    database,
    service,
    setTime,
    accept,
    pickup,
    startTransit,
    deliver,
  };
}

test("allows pickup after acceptance", async () => {
  const { pickup } = await setup();

  const assignment = await pickup();

  assert.equal(assignment.status, "PICKED_UP");

  assert.equal(assignment.version, 3);
});

test("pickup changes volunteer to ON_DELIVERY", async () => {
  const { database, pickup } = await setup();

  await pickup();

  assert.equal(
    database.tables.volunteers.get("V1")?.status,
    "ON_DELIVERY",
  );

  assert.equal(
    database.tables.donations.get("D1")?.status,
    "PICKED_UP",
  );
});

test("prevents pickup before acceptance", async () => {
  const { id, service } = await setup();

  await assert.rejects(
    () =>
      service.fulfillAssignment(id, {
        action: "PICKUP",

        input: {
          expectedVersion: 1,
        },
      }),

    /Cannot perform PICKUP/,
  );
});

test("prevents premature pickup", async () => {
  const {
    id,
    service,
    accept,
    setTime,
  } = await setup();

  await accept();

  setTime("2026-12-19T12:05:00.000Z");

  await assert.rejects(
    () =>
      service.fulfillAssignment(id, {
        action: "PICKUP",

        input: {
          expectedVersion: 2,
        },
      }),

    /not yet available/,
  );
});

test("prevents pickup after deadline", async () => {
  const {
    id,
    service,
    accept,
    setTime,
  } = await setup();

  await accept();

  setTime("2026-12-19T13:10:00.000Z");

  await assert.rejects(
    () =>
      service.fulfillAssignment(id, {
        action: "PICKUP",

        input: {
          expectedVersion: 2,
        },
      }),

    /deadline has passed/,
  );
});

test("pickup preserves NGO reservation", async () => {
  const { database, pickup } = await setup();

  await pickup();

  const ngo = database.tables.ngos.get("N1");

  assert.equal(ngo?.reservedCapacity, 250);

  assert.equal(ngo?.receivedQuantity, 100);
});

test("allows transit after pickup", async () => {
  const { startTransit } = await setup();

  const assignment = await startTransit();

  assert.equal(
    assignment.status,
    "IN_TRANSIT",
  );

  assert.equal(assignment.version, 4);
});

test("prevents transit before pickup", async () => {
  const {
    id,
    service,
    accept,
  } = await setup();

  await accept();

  await assert.rejects(
    () =>
      service.fulfillAssignment(id, {
        action: "START_TRANSIT",

        input: {
          expectedVersion: 2,
        },
      }),

    /Cannot perform START_TRANSIT/,
  );
});

test("prevents delivery before transit", async () => {
  const {
    id,
    service,
    pickup,
  } = await setup();

  await pickup();

  await assert.rejects(
    () =>
      service.fulfillAssignment(id, {
        action: "DELIVER",

        input: {
          expectedVersion: 3,
        },
      }),

    /Cannot perform DELIVER/,
  );
});

test("completes full delivery lifecycle", async () => {
  const { deliver } = await setup();

  const assignment = await deliver();

  assert.equal(
    assignment.status,
    "DELIVERED",
  );

  assert.equal(assignment.version, 5);

  assert.equal(assignment.history.length, 5);

  assert.deepEqual(
    assignment.history.map(
      (event) => event.toStatus,
    ),

    [
      "ASSIGNED",
      "ACCEPTED",
      "PICKED_UP",
      "IN_TRANSIT",
      "DELIVERED",
    ],
  );
});

test("delivery releases volunteer", async () => {
  const { database, deliver } = await setup();

  await deliver();

  assert.equal(
    database.tables.volunteers.get("V1")?.status,
    "AVAILABLE",
  );
});

test("delivery completes donation", async () => {
  const { database, deliver } = await setup();

  await deliver();

  assert.equal(
    database.tables.donations.get("D1")?.status,
    "DELIVERED",
  );
});

test("delivery transfers reserved food to received food", async () => {
  const { database, deliver } = await setup();

  await deliver();

  const ngo = database.tables.ngos.get("N1");

  assert.equal(ngo?.reservedCapacity, 100);

  assert.equal(ngo?.receivedQuantity, 250);
});

test("delivery preserves NGO capacity invariant", async () => {
  const { database, deliver } = await setup();

  const before =
    database.tables.ngos.get("N1");

  assert.ok(before);

  const previousRemaining =
    before.totalCapacity -
    before.reservedCapacity -
    before.receivedQuantity;

  await deliver();

  const after =
    database.tables.ngos.get("N1");

  assert.ok(after);

  const currentRemaining =
    after.totalCapacity -
    after.reservedCapacity -
    after.receivedQuantity;

  assert.equal(
    currentRemaining,
    previousRemaining,
  );
});

test("delivery stores actual performance", async () => {
  const { deliver } = await setup();

  const assignment = await deliver();

  const performance = assignment.performance;

  assert.ok(performance);

  assert.equal(
    performance.actualDurationMinutes,
    35,
  );

  assert.equal(
    performance.actualSlackMinutes,
    25,
  );

  assert.equal(
    performance.deliveredOnTime,
    true,
  );

  assert.equal(
    performance.lateByMinutes,
    0,
  );
});

test("records late delivery performance", async () => {
  const { deliver } = await setup();

  const assignment = await deliver(
    "2026-12-19T13:05:00.000Z",
  );

  const performance = assignment.performance;

  assert.ok(performance);

  assert.equal(
    performance.deliveredOnTime,
    false,
  );

  assert.equal(
    performance.lateByMinutes,
    5,
  );

  assert.equal(
    performance.actualSlackMinutes,
    -5,
  );
});

test("duplicate delivery cannot double count food", async () => {
  const {
    id,
    database,
    service,
    deliver,
  } = await setup();

  await deliver();

  const before = database.snapshot();

  await assert.rejects(
    () =>
      service.fulfillAssignment(id, {
        action: "DELIVER",

        input: {
          expectedVersion: 5,
        },
      }),
  );

  assert.deepEqual(
    database.snapshot(),
    before,
  );
});

test("concurrent delivery requests have one winner", async () => {
  const {
    id,
    database,
    service,
    startTransit,
  } = await setup();

  await startTransit();

  const results = await Promise.allSettled([
    service.fulfillAssignment(id, {
      action: "DELIVER",

      input: {
        expectedVersion: 4,
      },
    }),

    service.fulfillAssignment(id, {
      action: "DELIVER",

      input: {
        expectedVersion: 4,
      },
    }),
  ]);

  assert.equal(
    results.filter(
      (result) =>
        result.status === "fulfilled",
    ).length,

    1,
  );

  assert.equal(
    database.tables.ngos.get("N1")
      ?.receivedQuantity,

    250,
  );
});

test("reports transportation exception", async () => {
  const {
    id,
    service,
    startTransit,
  } = await setup();

  await startTransit();

  const assignment =
    await service.fulfillAssignment(id, {
      action: "REPORT_EXCEPTION",

      input: {
        expectedVersion: 4,

        reasonCode: "VEHICLE_BREAKDOWN",
      },
    });

  assert.equal(
    assignment.status,
    "EXCEPTION",
  );

  assert.equal(assignment.version, 5);

  assert.equal(
    assignment.history[4]?.reasonCode,
    "VEHICLE_BREAKDOWN",
  );
});

test("exception preserves resource ownership", async () => {
  const {
    id,
    service,
    database,
    startTransit,
  } = await setup();

  await startTransit();

  await service.fulfillAssignment(id, {
    action: "REPORT_EXCEPTION",

    input: {
      expectedVersion: 4,

      reasonCode: "VEHICLE_BREAKDOWN",
    },
  });

  assert.equal(
    database.tables.volunteers.get("V1")?.status,
    "ON_DELIVERY",
  );

  assert.equal(
    database.tables.ngos.get("N1")
      ?.reservedCapacity,

    250,
  );

  assert.equal(
    database.tables.donations.get("D1")?.status,
    "EXCEPTION",
  );
});

test("coordinator can resume transportation", async () => {
  const {
    id,
    service,
    startTransit,
  } = await setup();

  await startTransit();

  await service.fulfillAssignment(id, {
    action: "REPORT_EXCEPTION",

    input: {
      expectedVersion: 4,

      reasonCode: "TRAFFIC_DISRUPTION",
    },
  });

  const resumed =
    await service.fulfillAssignment(id, {
      action: "RESUME_TRANSIT",

      input: {
        expectedVersion: 5,
      },
    });

  assert.equal(resumed.status, "IN_TRANSIT");

  assert.equal(resumed.version, 6);

  assert.equal(
    resumed.history[5]?.actor,
    "COORDINATOR",
  );
});

test("delivery succeeds after exception recovery", async () => {
  const {
    id,
    service,
    database,
    startTransit,
    setTime,
  } = await setup();

  await startTransit();

  await service.fulfillAssignment(id, {
    action: "REPORT_EXCEPTION",

    input: {
      expectedVersion: 4,

      reasonCode: "TRAFFIC_DISRUPTION",
    },
  });

  await service.fulfillAssignment(id, {
    action: "RESUME_TRANSIT",

    input: {
      expectedVersion: 5,
    },
  });

  setTime("2026-12-19T12:45:00.000Z");

  const delivered =
    await service.fulfillAssignment(id, {
      action: "DELIVER",

      input: {
        expectedVersion: 6,
      },
    });

  assert.equal(delivered.status, "DELIVERED");

  assert.equal(delivered.version, 7);

  assert.equal(
    database.tables.ngos.get("N1")
      ?.receivedQuantity,

    250,
  );
});

test("prevents cancellation after pickup", async () => {
  const {
    id,
    service,
    database,
    pickup,
  } = await setup();

  await pickup();

  const before = database.snapshot();

  await assert.rejects(
    () =>
      service.cancelAssignment(id, {
        expectedVersion: 3,

        reasonCode: "COORDINATOR_CANCELLED",
      }),
  );

  assert.deepEqual(database.snapshot(), before);
});

test("inconsistent NGO reservation prevents delivery", async () => {
  const {
    id,
    service,
    database,
    startTransit,
  } = await setup();

  await startTransit();

  const ngo = database.tables.ngos.get("N1");

  assert.ok(ngo);

  database.tables.ngos.set("N1", {
    ...ngo,

    reservedCapacity: 10,
  });

  const before = database.snapshot();

  await assert.rejects(
    () =>
      service.fulfillAssignment(id, {
        action: "DELIVER",

        input: {
          expectedVersion: 4,
        },
      }),

    /NGO capacity state is inconsistent/,
  );

  assert.deepEqual(database.snapshot(), before);
});

test("rejects stale pickup version", async () => {
  const {
    id,
    service,
    accept,
    setTime,
  } = await setup();

  await accept();

  setTime("2026-12-19T12:12:00.000Z");

  await assert.rejects(
    () =>
      service.fulfillAssignment(id, {
        action: "PICKUP",

        input: {
          expectedVersion: 1,
        },
      }),

    /version conflict/,
  );
});

test("calculates correct prediction error", async () => {
  const { deliver } = await setup();

  const assignment = await deliver();

  const performance =
    calculateDeliveryPerformance(
      {
        createdAt: assignment.createdAt,

        decision: {
          ...assignment.decision,

          estimatedDurationMinutes: 30,
        },
      },

      "2026-12-19T13:00:00.000Z",

      "2026-12-19T12:35:00.000Z",
    );

  assert.equal(
    performance.predictionErrorMinutes,
    5,
  );

  assert.equal(
    performance.absoluteErrorMinutes,
    5,
  );
});