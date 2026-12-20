import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { api, load, matchReport } from "./src/model.ts";
import { seedScenario, assignmentBody } from "./src/scenario.ts";

// Isolated Express instance with an empty in-memory database. No calls to the user's running API.
test("seed → recommend → dispatch → automatic recovery → deliver → analytics", async (t) => {
  process.env.AUTO_RECOVERY_ON_REJECTION = "true";
  const { default: app } = await import("../backend/dist/app.js");
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  const fetchOriginal = globalThis.fetch;
  t.mock.method(globalThis, "fetch", (url, init) =>
    fetchOriginal(new URL(url, base), init),
  );
  const id = await seedScenario();
  await assert.rejects(seedScenario(), /empty local server/);
  const r = await matchReport(id);
  const best = r.recommendations[0];
  assert.equal(best.tier, "PREFERRED");
  const assignment = await api("assignments", "POST", assignmentBody(id, best));
  const rejected = await api(
    "assignments/" + assignment.id + "/reject",
    "PATCH",
    { expectedVersion: assignment.version, reasonCode: "VOLUNTEER_DECLINED" },
  );
  assert.equal(rejected.recovery.outcome, "RECOVERED");
  let active = rejected.recovery.replacement;
  assert.notEqual(active.volunteerId, assignment.volunteerId);
  assert.equal(active.recoveryOfAssignmentId, assignment.id);
  for (const action of ["accept", "pickup", "start-transit", "deliver"]) {
    active = await api("assignments/" + active.id + "/" + action, "PATCH", {
      expectedVersion: active.version,
    });
  }
  assert.equal(active.status, "DELIVERED");
  const report = await api("analytics/recovery");
  assert.equal(report.assignments.mealsDeliveredAfterRecovery, 180);
  const state = await load();
  assert.equal(
    state.ngos.reduce((n, x) => n + x.reservedCapacity, 0),
    0,
  );
  assert.equal(
    state.ngos.reduce((n, x) => n + x.receivedQuantity, 0),
    180,
  );
});
