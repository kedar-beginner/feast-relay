import { test } from "node:test";
import assert from "node:assert/strict";
import { Coordinator } from "../dist/database/durable.js";
import { database } from "../dist/database/database.instance.js";
import { recoveryEventRepository as events } from "../dist/modules/analytics/recovery-event.instance.js";

function fake() {
  return {
    rev: 0,
    rows: new Map(),
    async revision() {
      return this.rev;
    },
    async read() {
      return new Map(this.rows);
    },
    async write(n, changes) {
      assert.equal(n, this.rev);
      for (const [k, v] of changes)
        v === null ? this.rows.delete(k) : this.rows.set(k, v);
      this.rev++;
    },
  };
}
const noop = async () => {};
test("restart restores five collections, recovery history and eviction counter", async () => {
  const store = fake(),
    c = new Coordinator(store);
  await c.run(async () => {
    database.transaction((d) => {
      for (const table of Object.values(d))
        table.set("id1", { id: "id1", key: "id1" });
    });
    events.restore([{ id: "r", originalAssignmentId: "id1" }], 2);
  });
  assert.equal(store.rev, 1);
  assert.equal(store.rows.size, 7);
  for (const table of Object.values(database.tables)) table.clear();
  events.restore([], 0);
  await new Coordinator(store).run(noop);
  for (const table of Object.values(database.tables))
    assert.equal(table.get("id1").id, "id1");
  assert.equal(events.findByAssignmentId("id1").length, 1);
  assert.equal(events.droppedCount(), 2);
  assert.equal(store.rev, 1);
});
test("domain failure never commits", async () => {
  const s = fake(),
    c = new Coordinator(s);
  await assert.rejects(
    c.run(async () => {
      database.tables.ngos.set("x", { id: "x" });
      throw Error("fail");
    }),
    /fail/,
  );
  assert.equal(database.tables.ngos.size, 0);
  assert.equal(s.rev, 0);
});
test("conflict rolls back and reloads before the next read", async () => {
  const s = fake(),
    c = new Coordinator(s);
  s.write = async () => {
    s.rev++;
    s.rows.set("volunteers#v", '{"id":"v"}');
    throw Error("conflict");
  };
  await assert.rejects(
    c.run(async () => database.tables.ngos.set("x", { id: "x" })),
    { statusCode: 503 },
  );
  assert.equal(database.tables.ngos.size, 0);
  await c.run(noop);
  assert.equal(database.tables.volunteers.size, 1);
});
test("concurrent callers cannot double reserve", async () => {
  const s = fake(),
    c = new Coordinator(s);
  const reserve = () =>
    c.run(async () => {
      const map = database.tables.ngos;
      if (map.has("n")) throw Error("reserved");
      await new Promise((resolve) => setImmediate(resolve));
      map.set("n", { id: "n", reservedCapacity: 180 });
    });
  const result = await Promise.allSettled([reserve(), reserve()]);
  assert.deepEqual(
    result.map((r) => r.status),
    ["fulfilled", "rejected"],
  );
  assert.equal(s.rev, 1);
});
test("oversized commits fail closed", async () => {
  const s = fake(),
    c = new Coordinator(s);
  await assert.rejects(
    c.run(async () => {
      for (let i = 0; i < 100; i++)
        database.tables.ngos.set(String(i), { id: String(i) });
    }),
    { statusCode: 503 },
  );
  assert.equal(s.rev, 0);
  assert.equal(database.tables.ngos.size, 0);
});
