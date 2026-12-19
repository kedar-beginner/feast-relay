import test from "node:test";

import assert from "node:assert/strict";

import {
  InMemoryDatabase,
} from "../src/database/in-memory.database.js";

import type {
  DatabaseState,
} from "../src/database/database.types.js";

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

function createDonation(): Donation {
  return {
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
  };
}

function createVolunteer(): Volunteer {
  return {
    id: "V1",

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

function createDatabase(): InMemoryDatabase {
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

  return database;
}

test("creates empty database", () => {
  const database = new InMemoryDatabase();

  assert.equal(database.tables.donations.size, 0);

  assert.equal(database.tables.volunteers.size, 0);

  assert.equal(database.tables.ngos.size, 0);

  assert.equal(database.tables.assignments.size, 0);

  assert.equal(database.currentRevision, 0);
});

test("commits successful transaction", () => {
  const database = new InMemoryDatabase();

  database.transaction((draft) => {
    draft.donations.set(
      "D1",
      createDonation(),
    );
  });

  assert.equal(database.tables.donations.size, 1);

  assert.equal(database.currentRevision, 1);
});

test("returns transaction result", () => {
  const database = new InMemoryDatabase();

  const result = database.transaction(
    (draft) => {
      draft.donations.set(
        "D1",
        createDonation(),
      );

      return {
        success: true,
        donationId: "D1",
      };
    },
  );

  assert.deepEqual(result, {
    success: true,
    donationId: "D1",
  });
});

test("commits changes across multiple tables", () => {
  const database = createDatabase();

  database.transaction((draft) => {
    const donation =
      draft.donations.get("D1");

    const volunteer =
      draft.volunteers.get("V1");

    const ngo =
      draft.ngos.get("N1");

    assert.ok(donation);
    assert.ok(volunteer);
    assert.ok(ngo);

    draft.donations.set("D1", {
      ...donation,

      status: "ASSIGNED",
    });

    draft.volunteers.set("V1", {
      ...volunteer,

      status: "ASSIGNED",
    });

    draft.ngos.set("N1", {
      ...ngo,

      reservedCapacity:
        ngo.reservedCapacity + 150,
    });
  });

  const snapshot = database.snapshot();

  assert.equal(
    snapshot.donations.get("D1")?.status,
    "ASSIGNED",
  );

  assert.equal(
    snapshot.volunteers.get("V1")?.status,
    "ASSIGNED",
  );

  assert.equal(
    snapshot.ngos.get("N1")?.reservedCapacity,
    250,
  );
});

test("rolls back failed transaction", () => {
  const database = createDatabase();

  const before = database.snapshot();

  assert.throws(
    () =>
      database.transaction((draft) => {
        draft.donations.delete("D1");

        throw new Error(
          "Simulated transaction failure",
        );
      }),

    /Simulated transaction failure/,
  );

  assert.deepEqual(
    database.snapshot(),
    before,
  );
});

test("rolls back partial updates across tables", () => {
  const database = createDatabase();

  const before = database.snapshot();

  assert.throws(
    () =>
      database.transaction((draft) => {
        const donation =
          draft.donations.get("D1");

        const volunteer =
          draft.volunteers.get("V1");

        assert.ok(donation);
        assert.ok(volunteer);

        draft.donations.set("D1", {
          ...donation,

          status: "ASSIGNED",
        });

        draft.volunteers.set("V1", {
          ...volunteer,

          status: "ASSIGNED",
        });

        throw new Error(
          "NGO capacity reservation failed",
        );
      }),

    /NGO capacity reservation failed/,
  );

  assert.deepEqual(
    database.snapshot(),
    before,
  );
});

test("failed transaction does not increment revision", () => {
  const database = createDatabase();

  assert.throws(() =>
    database.transaction(() => {
      throw new Error("Failure");
    }),
  );

  assert.equal(database.currentRevision, 0);
});

test("increments revision after each successful commit", () => {
  const database = createDatabase();

  database.transaction(() => true);

  database.transaction(() => true);

  database.transaction(() => true);

  assert.equal(database.currentRevision, 3);
});

test("releases transaction state after failure", () => {
  const database = createDatabase();

  assert.throws(() =>
    database.transaction(() => {
      throw new Error("Failure");
    }),
  );

  assert.equal(
    database.isTransactionActive,
    false,
  );

  assert.doesNotThrow(() =>
    database.transaction(() => true),
  );
});

test("rejects nested transactions", () => {
  const database = createDatabase();

  assert.throws(
    () =>
      database.transaction(() => {
        database.transaction(() => true);
      }),

    /Nested transactions/,
  );

  assert.equal(database.currentRevision, 0);
});

test("rejects asynchronous transaction callbacks", () => {
  const database = createDatabase();

  const before = database.snapshot();

  assert.throws(
    () =>
      database.transaction(async (draft) => {
        draft.donations.delete("D1");
      }),

    /must be synchronous/,
  );

  assert.deepEqual(
    database.snapshot(),
    before,
  );
});

test("prevents direct table access inside transactions", () => {
  const database = createDatabase();

  assert.throws(
    () =>
      database.transaction(() => {
        database.tables.donations.clear();
      }),

    /transaction draft/,
  );

  assert.equal(
    database.tables.donations.size,
    1,
  );
});

test("snapshot does not mutate stored records", () => {
  const database = createDatabase();

  const snapshot = database.snapshot();

  snapshot.donations.clear();

  assert.equal(
    database.tables.donations.size,
    1,
  );
});

test("rollback protects nested arrays", () => {
  const database = createDatabase();

  assert.throws(() =>
    database.transaction((draft) => {
      const ngo = draft.ngos.get("N1");

      assert.ok(ngo);

      ngo.acceptedFoodTypes.push("NON_VEG");

      throw new Error("Failure");
    }),
  );

  assert.deepEqual(
    database.tables.ngos.get("N1")
      ?.acceptedFoodTypes,

    ["VEG"],
  );
});

test("returned objects cannot mutate committed state", () => {
  const database = createDatabase();

  const result = database.transaction(
    (draft) => {
      const ngo = draft.ngos.get("N1");

      assert.ok(ngo);

      return ngo;
    },
  );

  result.acceptedFoodTypes.push("NON_VEG");

  assert.deepEqual(
    database.tables.ngos.get("N1")
      ?.acceptedFoodTypes,

    ["VEG"],
  );
});

test("retained draft cannot mutate committed state", () => {
  const database = createDatabase();

  const drafts: DatabaseState[] = [];

  database.transaction((draft) => {
    drafts.push(draft);
  });

  drafts[0]!.donations.clear();

  assert.equal(
    database.tables.donations.size,
    1,
  );
});

test("database instances remain isolated", () => {
  const first = createDatabase();

  const second = new InMemoryDatabase();

  assert.equal(first.tables.donations.size, 1);

  assert.equal(second.tables.donations.size, 0);
});

test("rollback preserves previously committed data", () => {
  const database = new InMemoryDatabase();

  database.transaction((draft) => {
    draft.donations.set(
      "D1",
      createDonation(),
    );
  });

  const before = database.snapshot();

  assert.throws(() =>
    database.transaction((draft) => {
      draft.donations.clear();

      throw new Error("Second transaction failed");
    }),
  );

  assert.deepEqual(
    database.snapshot(),
    before,
  );

  assert.equal(database.currentRevision, 1);
});