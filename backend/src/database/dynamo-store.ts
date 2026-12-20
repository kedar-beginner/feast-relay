import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  QueryCommand,
  TransactWriteCommand,
} from "@aws-sdk/lib-dynamodb";
import { randomUUID } from "node:crypto";
import type { Store } from "./durable.js";

export function openStore(): Store {
  const region = process.env.AWS_REGION,
    table = process.env.DYNAMODB_TABLE_NAME;
  const scope = process.env.FEAST_NAMESPACE;
  if (!region || !table || !scope || !/^[-a-z0-9]{1,64}$/.test(scope))
    throw Error("Set AWS_REGION, DYNAMODB_TABLE_NAME and FEAST_NAMESPACE");
  const TableName = table;
  const PK = "FEAST#v1#" + scope;
  const Key = { PK, SK: "!revision" };
  const client = DynamoDBDocumentClient.from(
    new DynamoDBClient({ region, maxAttempts: 3 }),
  );
  return {
    async revision() {
      const { Item } = await client.send(
        new GetCommand({ TableName, Key, ConsistentRead: true }),
      );
      if (!Item) return 0;
      if (!Number.isSafeInteger(Item.rev) || Item.rev < 1)
        throw Error("Invalid revision");
      return Item.rev as number;
    },
    async read() {
      let start: Record<string, any> | undefined;
      const rows = new Map<string, string>();
      do {
        const page = await client.send(
          new QueryCommand({
            TableName,
            ConsistentRead: true,
            KeyConditionExpression: "PK = :pk",
            ExpressionAttributeValues: { ":pk": PK },
            ExclusiveStartKey: start,
          }),
        );
        for (const item of page.Items ?? []) {
          if (item.SK === Key.SK) continue;
          if (typeof item.SK !== "string" || typeof item.body !== "string")
            throw Error("Invalid stored item");
          rows.set(item.SK, item.body);
        }
        start = page.LastEvaluatedKey;
      } while (start);
      // Event eviction must retain chronological order after a restart.
      const history = [...rows]
        .filter(([k]) => k.startsWith("events#"))
        .sort((a, b) =>
          JSON.parse(a[1]).recordedAt.localeCompare(
            JSON.parse(b[1]).recordedAt,
          ),
        );
      for (const [k, v] of history) {
        rows.delete(k);
        rows.set(k, v);
      }
      return rows;
    },
    async write(expected, changes) {
      const condition =
        expected === 0
          ? { ConditionExpression: "attribute_not_exists(PK)" }
          : {
              ConditionExpression: "#revision = :expected",
              ExpressionAttributeNames: { "#revision": "rev" },
              ExpressionAttributeValues: { ":expected": expected },
            };
      await client.send(
        new TransactWriteCommand({
          ClientRequestToken: randomUUID(),
          TransactItems: [
            {
              Put: {
                TableName,
                Item: { ...Key, rev: expected + 1 },
                ...condition,
              },
            },
            ...Array.from(changes, ([SK, body]) =>
              body === null
                ? { Delete: { TableName, Key: { PK, SK } } }
                : { Put: { TableName, Item: { PK, SK, body } } },
            ),
          ],
        }),
      );
    },
  };
}
