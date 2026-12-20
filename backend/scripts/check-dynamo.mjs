// Run from the unpacked probe directory, never the deployed service.
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  QueryCommand,
  TransactWriteCommand,
} from "@aws-sdk/lib-dynamodb";
import { api, load, matchReport } from "../../frontend/src/model.ts";
import { seedScenario, assignmentBody } from "../../frontend/src/scenario.ts";

const region = "ap-southeast-2",
  TableName = "FeastRelay-Production";
const phase = process.argv[2];
if (!phase) {
  const scope = "probe-" + randomUUID();
  const PK = "FEAST#v1#" + scope;
  console.log("Synthetic verification partition", PK);
  const client = DynamoDBDocumentClient.from(new DynamoDBClient({ region }));
  try {
    for (const step of ["seed", "restart", "verify"]) {
      const child = spawnSync(
        process.execPath,
        [fileURLToPath(import.meta.url), step],
        {
          env: {
            ...process.env,
            STORAGE_DRIVER: "dynamodb",
            FEAST_NAMESPACE: scope,
            DYNAMODB_TABLE_NAME: TableName,
            AWS_REGION: region,
            AUTO_RECOVERY_ON_REJECTION: "true",
            TIMEOUT_SCHEDULER_ENABLED: "false",
          },
          stdio: "inherit",
          timeout: 120000,
        },
      );
      if (child.error) throw child.error;
      assert.equal(child.status, 0, step + " failed");
    }
  } finally {
    const { Items = [], LastEvaluatedKey } = await client.send(
      new QueryCommand({
        TableName,
        KeyConditionExpression: "PK = :p",
        ExpressionAttributeValues: { ":p": PK },
        ProjectionExpression: "PK, SK",
        ConsistentRead: true,
      }),
    );
    assert(
      !LastEvaluatedKey && Items.length < 40,
      "Unexpected probe size, skipping cleanup",
    );
    if (Items.length)
      await client.send(
        new TransactWriteCommand({
          TransactItems: Items.map((row) => ({
            Delete: { TableName, Key: { PK, SK: row.SK } },
          })),
        }),
      );
    console.log("Probe cleanup complete:", Items.length, "rows removed");
    client.destroy();
  }
  console.log("DynamoDB rescue and restart verification passed");
} else {
  assert.match(process.env.FEAST_NAMESPACE ?? "", /^probe-[a-f0-9-]{36}$/);
  assert.equal(process.env.STORAGE_DRIVER, "dynamodb");
  assert.equal(process.env.DYNAMODB_TABLE_NAME, TableName);
  const { default: app } = await import("../dist/app.js");
  const { startStorage } = await import("../dist/database/durable.js");
  await startStorage();
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const original = globalThis.fetch;
  globalThis.fetch = (url, init) =>
    typeof url === "string" && url.startsWith("/api/")
      ? original(
          new URL(url, "http://127.0.0.1:" + server.address().port),
          init,
        )
      : original(url, init);
  try {
    if (phase === "seed") {
      const id = await seedScenario();
      const best = (await matchReport(id)).recommendations[0];
      const first = await api("assignments", "POST", assignmentBody(id, best));
      const result = await api("assignments/" + first.id + "/reject", "PATCH", {
        expectedVersion: first.version,
        reasonCode: "VOLUNTEER_DECLINED",
      });
      assert.equal(result.recovery.outcome, "RECOVERED");
      assert.notEqual(
        result.recovery.replacement.volunteerId,
        first.volunteerId,
      );
      console.log("Assigned and recovered");
    } else if (phase === "restart") {
      const state = await load();
      assert.equal(
        state.ngos.reduce((n, x) => n + x.reservedCapacity, 0),
        180,
      );
      assert.equal(state.volunteers.length, 3);
      let active = state.assignments.find((a) => a.status === "ASSIGNED");
      assert(active?.recoveryOfAssignmentId);
      const { database } =
        await import("../dist/database/database.instance.js");
      assert.equal(database.tables.assignmentIdempotency.size, 1);
      for (const action of ["accept", "pickup", "start-transit", "deliver"])
        active = await api("assignments/" + active.id + "/" + action, "PATCH", {
          expectedVersion: active.version,
        });
      assert.equal(active.status, "DELIVERED");
      console.log(
        "First restart: restored reservation, idempotency and delivery",
      );
    } else {
      const result = await api("analytics/recovery");
      assert.equal(result.assignments.mealsDeliveredAfterRecovery, 180);
      assert.equal(result.operations.successfulRecoveryCount, 1);
      const state = await load();
      assert.equal(
        state.ngos.reduce((n, x) => n + x.reservedCapacity, 0),
        0,
      );
      assert.equal(
        state.ngos.reduce((n, x) => n + x.receivedQuantity, 0),
        180,
      );
      console.log("Second restart: 180 received, 0 reserved, one recovery");
    }
  } finally {
    globalThis.fetch = original;
    server.close();
  }
}
