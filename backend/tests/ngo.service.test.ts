import test from "node:test";
import assert from "node:assert/strict";

import {
  InMemoryNgoRepository,
} from "../src/modules/ngos/ngo.repository.js";

import {
  NgoService,
} from "../src/modules/ngos/ngo.service.js";

import type {
  CreateNgoInput,
} from "../src/modules/ngos/ngo.schema.js";

import type {
  Ngo,
} from "../src/modules/ngos/ngo.types.js";

const validNgo: CreateNgoInput = {
  name: "Helping Hands Foundation",
  address: "Pan Bazaar, Guwahati, Assam",
  latitude: 26.185,
  longitude: 91.746,
  totalCapacity: 500,
  acceptedFoodTypes: ["VEG", "VEGAN"],
};

function setup() {
  const repository = new InMemoryNgoRepository();

  const service = new NgoService(repository);

  return { repository, service };
}

function createFixture(
  overrides: Partial<Ngo> = {},
): Ngo {
  const now = new Date().toISOString();

  return {
    ...validNgo,
    id: "test-ngo",
    reservedCapacity: 0,
    receivedQuantity: 0,
    status: "ACTIVE",
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

test("initializes NGO capacity correctly", async () => {
  const { service } = setup();

  const ngo = await service.createNgo(validNgo);

  assert.equal(ngo.remainingCapacity, 500);
  assert.equal(ngo.receivedQuantity, 0);
  assert.equal(ngo.reservedCapacity, 0);
});

test("calculates remaining capacity correctly", async () => {
  const { repository, service } = setup();

  await repository.create(
    createFixture({
      reservedCapacity: 100,
      receivedQuantity: 150,
    }),
  );

  const ngo = await service.getNgoById("test-ngo");

  assert.equal(ngo.remainingCapacity, 250);
});

test("excludes NGOs with exhausted capacity", async () => {
  const { repository, service } = setup();

  await repository.create(
    createFixture({
      reservedCapacity: 200,
      receivedQuantity: 300,
    }),
  );

  const available = await service.getAvailableNgos();

  assert.equal(available.length, 0);
});

test("excludes inactive NGOs", async () => {
  const { service } = setup();

  const ngo = await service.createNgo(validNgo);

  await service.updateStatus(ngo.id, {
    status: "INACTIVE",
  });

  const available = await service.getAvailableNgos();

  assert.equal(available.length, 0);
});

test("supports NGO reactivation", async () => {
  const { service } = setup();

  const ngo = await service.createNgo(validNgo);

  await service.updateStatus(ngo.id, {
    status: "INACTIVE",
  });

  await service.updateStatus(ngo.id, {
    status: "ACTIVE",
  });

  const available = await service.getAvailableNgos();

  assert.equal(available.length, 1);
  assert.equal(available[0]?.id, ngo.id);
});

test("throws for unknown NGO", async () => {
  const { service } = setup();

  await assert.rejects(
    () => service.getNgoById("unknown"),
    /NGO not found/,
  );
});

test("detects capacity overflow", async () => {
  const { repository, service } = setup();

  await repository.create(
    createFixture({
      reservedCapacity: 400,
      receivedQuantity: 200,
    }),
  );

  await assert.rejects(
    () => service.getNgoById("test-ngo"),
    /capacity invariant violated/,
  );
});

test("protects stored nested arrays from mutation", async () => {
  const { service } = setup();

  const ngo = await service.createNgo(validNgo);

  ngo.acceptedFoodTypes.push("NON_VEG");

  const stored = await service.getNgoById(ngo.id);

  assert.deepEqual(
    stored.acceptedFoodTypes,
    ["VEG", "VEGAN"],
  );
});