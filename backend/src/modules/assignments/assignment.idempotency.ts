import { z } from "zod";

import {
  AppError,
} from "../../errors/AppError.js";

import type {
  CreateAssignmentInput,
} from "./assignment.schema.js";

import type {
  Assignment,
  AssignmentIdempotencyRecord,
} from "./assignment.types.js";

export const idempotencyKeySchema = z
  .string()
  .min(8)
  .max(128)
  .regex(
    /^[A-Za-z0-9_-]+$/,
    "Invalid idempotency key format",
  );

export function createAssignmentFingerprint(
  input: CreateAssignmentInput,
): string {
  return JSON.stringify([
    input.donationId,

    input.volunteerId,

    input.ngoId,
  ]);
}

export function validateIdempotencyKey(
  key: string,
): string {
  const result =
    idempotencyKeySchema.safeParse(key);

  if (!result.success) {
    throw new AppError(
      "Invalid idempotency key",
      400,
    );
  }

  return result.data;
}

export function resolveAssignmentReplay(
  record: AssignmentIdempotencyRecord,

  fingerprint: string,
): Assignment {
  if (
    record.requestFingerprint !== fingerprint
  ) {
    throw new AppError(
      "Idempotency key already used with a different request",
      409,
    );
  }

  return structuredClone(record.response);
}