import test from "node:test";
import assert from "node:assert/strict";
import {
  demo,
  simulate,
  current,
  remaining,
  plans,
  load,
  recommendations,
  api,
} from "./src/model.ts";
test("decline reserves once, replaces volunteer and completes delivery", () => {
  const original = demo();
  let s = simulate(original, "d0", "reject");
  assert.equal(original.assignments[0].status, "ASSIGNED");
  assert.equal(s.assignments.find((a) => a.id === "a0").status, "REJECTED");
  assert.equal(current(s, "d0").recoveryOfAssignmentId, "a0");
  assert.notEqual(current(s, "d0").volunteerId, "v0");
  assert.equal(s.ngos[0].reservedCapacity, 180);
  for (const step of ["accept", "pickup", "start-transit", "deliver"])
    s = simulate(s, "d0", step);
  assert.equal(s.donations[0].status, "DELIVERED");
  assert.equal(s.ngos[0].reservedCapacity, 0);
  assert.equal(s.ngos[0].receivedQuantity, 290);
  assert.equal(remaining(s.ngos[0]), 310);
});
test("no alternate volunteer releases capacity", () => {
  const s = demo();
  s.volunteers = s.volunteers.slice(0, 3);
  const next = simulate(s, "d0", "reject");
  assert.equal(next.donations[0].status, "AVAILABLE");
  assert.equal(next.ngos[0].reservedCapacity, 0);
});
test("approval and assignment reserve the meal count", () => {
  const s = simulate(demo(), "d4", "approve"),
    d = s.donations[4],
    p = plans(s, d)[0];
  const next = simulate(s, d.id, "assign", p);
  assert.equal(next.ngos[0].reservedCapacity, 420);
  assert.equal(current(next, d.id).status, "ASSIGNED");
});
test("mock API reads lists, parses nested matches and posts version", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, options });
    return Response.json({
      data: url.includes("recommendations")
        ? { recommendations: [{ volunteer: { id: "v" }, ngo: { id: "n" } }] }
        : [],
    });
  });
  assert.deepEqual((await load()).donations, []);
  assert.deepEqual(await recommendations("a"), [
    { volunteerId: "v", ngoId: "n" },
  ]);
  await api("assignments/a/accept", "PATCH", { expectedVersion: 1 });
  assert.equal(calls.at(-1).url, "/api/v1/assignments/a/accept");
  assert.equal(calls.at(-1).options.body, '{"expectedVersion":1}');
});
test("API errors are surfaced", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ message: "Conflict" }, { status: 409 }),
  );
  await assert.rejects(load(), /Conflict/);
});
import {
  assignmentBody,
  recoveryMessage,
  seedScenario,
} from "./src/scenario.ts";
test("strict assignment body excludes rank and scoring details", () => {
  assert.deepEqual(
    assignmentBody("d", {
      volunteerId: "v",
      ngoId: "n",
      tier: "PREFERRED",
      rank: 1,
      score: 98,
    }),
    { donationId: "d", volunteerId: "v", ngoId: "n" },
  );
  assert.throws(() => assignmentBody("d", { tier: "FALLBACK" }), /Fallback/);
});
test("manual intervention is visible even for a successful HTTP request", () => {
  assert.match(
    recoveryMessage(
      { outcome: "NO_REPLACEMENT_FOUND", requiresManualIntervention: true },
      String,
    ),
    /Coordinator review/,
  );
});
test("sample loader stops before writing to a populated API", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push(init.method);
    return Response.json({ data: url.endsWith("ngos") ? [{ id: "n" }] : [] });
  });
  await assert.rejects(seedScenario(), /empty local server/);
  assert.deepEqual(calls, ["GET", "GET", "GET", "GET"]);
});
