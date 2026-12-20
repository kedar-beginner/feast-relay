import test from "node:test";
import assert from "node:assert/strict";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { openStore } from "../dist/database/dynamo-store.js";

test("SDK commands scope keys, paginate consistently, and condition every write", async (t) => {
  Object.assign(process.env, {
    AWS_REGION: "ap-southeast-2",
    DYNAMODB_TABLE_NAME: "test",
    FEAST_NAMESPACE: "test",
  });
  const sent = [];
  t.mock.method(DynamoDBDocumentClient.prototype, "send", async (command) => {
    const q = command.input;
    sent.push(q);
    if (q.Key) return { Item: { rev: 5 } };
    if (q.TransactItems) return {};
    if (q.ExclusiveStartKey)
      return { Items: [{ SK: "ngos#n", body: '{"id":"n"}' }] };
    return {
      Items: [{ SK: "!revision", rev: 5 }],
      LastEvaluatedKey: { PK: "FEAST#v1#test", SK: "!revision" },
    };
  });
  const store = openStore();
  assert.equal(await store.revision(), 5);
  assert.deepEqual(await store.read(), new Map([["ngos#n", '{"id":"n"}']]));
  assert.equal(sent[0].ConsistentRead, true);
  assert.equal(sent[1].ConsistentRead, true);
  assert.equal(sent[2].ExclusiveStartKey.SK, "!revision");
  await store.write(
    5,
    new Map([
      ["ngos#n", null],
      ["events#x", '{"id":"x"}'],
    ]),
  );
  const ops = sent[3].TransactItems;
  assert.equal(ops.length, 3);
  assert.equal(ops[0].Put.ExpressionAttributeValues[":expected"], 5);
  assert.equal(ops[0].Put.Item.rev, 6);
  assert.equal(ops[1].Delete.Key.PK, "FEAST#v1#test");
  assert.equal(ops[2].Put.Item.SK, "events#x");
  await store.write(0, new Map([["ngos#n", "{}"]]));
  assert.equal(
    sent[4].TransactItems[0].Put.ConditionExpression,
    "attribute_not_exists(PK)",
  );
});
