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
  InMemoryVolunteerRepository,
} from "../src/modules/volunteers/volunteer.repository.js";

import {
  InMemoryDonationRepository,
} from "../src/modules/donations/donation.repository.js";

import {
  InMemoryNgoRepository,
} from "../src/modules/ngos/ngo.repository.js";

import type {
  Donation,
} from "../src/modules/donations/donation.types.js";

import type {
  Volunteer,
} from "../src/modules/volunteers/volunteer.types.js";

import type {
  Ngo,
} from "../src/modules/ngos/ngo.types.js";

const now =
  "2026-12-19T12:00:00.000Z";

function createDonation(
  id = "D1",
): Donation {
  return {
    id,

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
  };
}

function createVolunteer(
  id = "V1",
): Volunteer {
  return {
    id,

    name: "Test Volunteer",

    phone: "9000000001",

    vehicleType: "BIKE",

    capacity: 200,

    latitude: 26.182,

    longitude: 91.75,

    status: "AVAILABLE",

    createdAt: now,

    updatedAt: now,
  };
}

function createNgo(): Ngo {
  return {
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
  };
}

const input = {
  donationId: "D1",

  volunteerId: "V1",

  ngoId: "N1",
};

function setup() {
  const database = new InMemoryDatabase();

  database.tables.donations.set(
    "D1",
    createDonation(),
  );

  database.tables.volunteers.set(
    "V1",
    createVolunteer(),
  );

  database.tables.ngos.set(
    "N1",
    createNgo(),
  );

  const repository =
    new InMemoryAssignmentRepository(database);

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

test("creates assignment successfully", async () => {
  const { service } = setup();

  const assignment =
    await service.createAssignment(input);

  assert.ok(assignment.id);

  assert.equal(assignment.status, "ASSIGNED");

  assert.equal(assignment.quantity, 150);

  assert.equal(assignment.version, 1);

  assert.equal(assignment.history.length, 1);
});

test("atomically reserves all resources", async () => {
  const { database, service } = setup();

  const assignment =
    await service.createAssignment(input);

  const state = database.snapshot();

  assert.equal(
    state.donations.get("D1")?.status,
    "ASSIGNED",
  );

  assert.equal(
    state.volunteers.get("V1")?.status,
    "ASSIGNED",
  );

  assert.equal(
    state.ngos.get("N1")?.reservedCapacity,
    250,
  );

  assert.equal(
    state.ngos.get("N1")?.receivedQuantity,
    100,
  );

  assert.equal(
    state.assignments.has(assignment.id),
    true,
  );

  assert.equal(database.currentRevision, 1);
});

test("stores decision snapshot", async () => {
  const { service } = setup();

  const assignment =
    await service.createAssignment(input);

  assert.ok(
    assignment.decision.matchingScore > 0,
  );

  assert.equal(
    assignment.decision.recommendationTier,
    "PREFERRED",
  );

  assert.equal(
    assignment.decision.evaluatedAt,
    now,
  );

  assert.ok(
    assignment.decision.deadlineSlackMinutes > 0,
  );
});

test("sets correct acceptance deadline", async () => {
  const { service } = setup();

  const assignment =
    await service.createAssignment(input);

  assert.equal(
    assignment.acceptanceDeadline,
    "2026-12-19T12:05:00.000Z",
  );
});

test("rejects unknown donation", async () => {
  const { service } = setup();

  await assert.rejects(
    () =>
      service.createAssignment({
        ...input,
        donationId: "unknown",
      }),

    /Donation not found/,
  );
});

test("rejects unknown volunteer", async () => {
  const { service } = setup();

  await assert.rejects(
    () =>
      service.createAssignment({
        ...input,
        volunteerId: "unknown",
      }),

    /Volunteer not found/,
  );
});

test("rejects unknown NGO", async () => {
  const { service } = setup();

  await assert.rejects(
    () =>
      service.createAssignment({
        ...input,
        ngoId: "unknown",
      }),

    /NGO not found/,
  );
});

test("rejects unavailable donation", async () => {
  const { database, service } = setup();

  database.tables.donations.set("D1", {
    ...createDonation(),

    status: "PENDING_APPROVAL",
  });

  await assert.rejects(
    () => service.createAssignment(input),

    /Donation is no longer available/,
  );
});

test("rejects offline volunteer", async () => {
  const { database, service } = setup();

  database.tables.volunteers.set("V1", {
    ...createVolunteer(),

    status: "OFFLINE",
  });

  await assert.rejects(
    () => service.createAssignment(input),

    /Volunteer is no longer available/,
  );
});

test("rejects inactive NGO", async () => {
  const { database, service } = setup();

  database.tables.ngos.set("N1", {
    ...createNgo(),

    status: "INACTIVE",
  });

  await assert.rejects(
    () => service.createAssignment(input),

    /NGO is no longer active/,
  );
});

test("rejects insufficient vehicle capacity", async () => {
  const { database, service } = setup();

  database.tables.volunteers.set("V1", {
    ...createVolunteer(),

    capacity: 50,
  });

  await assert.rejects(
    () => service.createAssignment(input),

    /Volunteer capacity is insufficient/,
  );
});

test("rejects incompatible food category", async () => {
  const { database, service } = setup();

  database.tables.ngos.set("N1", {
    ...createNgo(),

    acceptedFoodTypes: ["NON_VEG"],
  });

  await assert.rejects(
    () => service.createAssignment(input),

    /does not accept this food type/,
  );
});

test("rejects insufficient NGO remaining capacity", async () => {
  const { database, service } = setup();

  database.tables.ngos.set("N1", {
    ...createNgo(),

    totalCapacity: 300,
  });

  const before = database.snapshot();

  await assert.rejects(
    () => service.createAssignment(input),

    /insufficient remaining capacity/,
  );

  assert.deepEqual(database.snapshot(), before);
});

test("rejects expired donation without mutation", async () => {
  const { database, service } = setup();

  database.tables.donations.set("D1", {
    ...createDonation(),

    deliveryDeadline:
      "2026-12-19T11:00:00.000Z",
  });

  const before = database.snapshot();

  await assert.rejects(
    () => service.createAssignment(input),

    /no longer feasible/,
  );

  assert.deepEqual(database.snapshot(), before);
});

test("rejects route that cannot meet deadline", async () => {
  const { database, service } = setup();

  database.tables.donations.set("D1", {
    ...createDonation(),

    deliveryDeadline:
      "2026-12-19T12:15:00.000Z",
  });

  await assert.rejects(
    () => service.createAssignment(input),

    /no longer feasible/,
  );
});

test("rejects fallback route requiring review", async () => {
  const { database, service } = setup();

  database.tables.donations.set("D1", {
    ...createDonation(),

    deliveryDeadline:
      "2026-12-19T12:29:00.000Z",
  });

  await assert.rejects(
    () => service.createAssignment(input),

    /requires coordinator review/,
  );

  assert.equal(
    database.tables.assignments.size,
    0,
  );
});

test("rejects duplicate assignment creation", async () => {
  const { database, service } = setup();

  await service.createAssignment(input);

  const before = database.snapshot();

  await assert.rejects(
    () => service.createAssignment(input),

    /Donation is no longer available/,
  );

  assert.deepEqual(database.snapshot(), before);

  assert.equal(
    database.tables.assignments.size,
    1,
  );
});

test("only one concurrent request reserves a volunteer", async () => {
  const { database, service } = setup();

  database.tables.donations.set(
    "D2",
    createDonation("D2"),
  );

  const results = await Promise.allSettled([
    service.createAssignment(input),

    service.createAssignment({
      ...input,
      donationId: "D2",
    }),
  ]);

  const successful = results.filter(
    (result) => result.status === "fulfilled",
  );

  const failed = results.filter(
    (result) => result.status === "rejected",
  );

  assert.equal(successful.length, 1);

  assert.equal(failed.length, 1);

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

test("only one volunteer can reserve the same donation", async () => {
  const { database, service } = setup();

  database.tables.volunteers.set(
    "V2",
    createVolunteer("V2"),
  );

  const results = await Promise.allSettled([
    service.createAssignment(input),

    service.createAssignment({
      ...input,
      volunteerId: "V2",
    }),
  ]);

  assert.equal(
    results.filter(
      (result) => result.status === "fulfilled",
    ).length,
    1,
  );

  assert.equal(
    database.tables.assignments.size,
    1,
  );
});

test("prevents concurrent NGO capacity overbooking", async () => {
  const { database, service } = setup();

  database.tables.donations.set(
    "D2",
    createDonation("D2"),
  );

  database.tables.volunteers.set(
    "V2",
    createVolunteer("V2"),
  );

  database.tables.ngos.set("N1", {
    ...createNgo(),

    totalCapacity: 400,
  });

  const results = await Promise.allSettled([
    service.createAssignment(input),

    service.createAssignment({
      donationId: "D2",
      volunteerId: "V2",
      ngoId: "N1",
    }),
  ]);

  assert.equal(
    results.filter(
      (result) => result.status === "fulfilled",
    ).length,
    1,
  );

  const ngo = database.tables.ngos.get("N1");

  assert.ok(ngo);

  assert.equal(ngo.reservedCapacity, 250);

  assert.ok(
    ngo.reservedCapacity +
      ngo.receivedQuantity <=
      ngo.totalCapacity,
  );
});

test("allows independent assignments when capacity permits", async () => {
  const { database, service } = setup();

  database.tables.donations.set(
    "D2",
    createDonation("D2"),
  );

  database.tables.volunteers.set(
    "V2",
    createVolunteer("V2"),
  );

  const results = await Promise.all([
    service.createAssignment(input),

    service.createAssignment({
      donationId: "D2",
      volunteerId: "V2",
      ngoId: "N1",
    }),
  ]);

  assert.equal(results.length, 2);

  assert.equal(
    database.tables.assignments.size,
    2,
  );

  assert.equal(
    database.tables.ngos.get("N1")
      ?.reservedCapacity,
    400,
  );
});

test("repositories see latest committed database state", async () => {
  const { database, service } = setup();

  const donations =
    new InMemoryDonationRepository(database);

  const volunteers =
    new InMemoryVolunteerRepository(database);

  const ngos =
    new InMemoryNgoRepository(database);

  await service.createAssignment(input);

  const donation =
    await donations.findById("D1");

  const volunteer =
    await volunteers.findById("V1");

  const ngo = await ngos.findById("N1");

  assert.equal(donation?.status, "ASSIGNED");

  assert.equal(volunteer?.status, "ASSIGNED");

  assert.equal(ngo?.reservedCapacity, 250);
});

test("location updates preserve active assignment", async () => {
  const { database, service } = setup();

  const volunteers =
    new InMemoryVolunteerRepository(database);

  await service.createAssignment(input);

  await volunteers.updateLocation(
    "V1",
    26.19,
    91.76,
  );

  const volunteer =
    await volunteers.findById("V1");

  assert.equal(volunteer?.status, "ASSIGNED");

  assert.equal(volunteer?.latitude, 26.19);
});

test("manual availability cannot overwrite assignment", async () => {
  const { database, service } = setup();

  const volunteers =
    new InMemoryVolunteerRepository(database);

  await service.createAssignment(input);

  await assert.rejects(
    () =>
      volunteers.updateAvailability(
        "V1",
        "AVAILABLE",
      ),

    /Cannot change availability/,
  );
});

test("stale volunteer object cannot overwrite reservation", async () => {
  const { database, service } = setup();

  const volunteers =
    new InMemoryVolunteerRepository(database);

  const staleVolunteer =
    await volunteers.findById("V1");

  assert.ok(staleVolunteer);

  await service.createAssignment(input);

  await assert.rejects(
    () => volunteers.update(staleVolunteer),

    /Cannot overwrite an active assignment/,
  );

  const current =
    await volunteers.findById("V1");

  assert.equal(current?.status, "ASSIGNED");
});