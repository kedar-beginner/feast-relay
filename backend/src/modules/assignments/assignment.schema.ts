import { z } from "zod";

export const createAssignmentSchema =
  z.strictObject({
    donationId: z.string().trim().min(1).max(100),

    volunteerId: z.string().trim().min(1).max(100),

    ngoId: z.string().trim().min(1).max(100),
  });

export type CreateAssignmentInput = z.infer<
  typeof createAssignmentSchema
>;

export const acceptAssignmentSchema =
  z.strictObject({
    expectedVersion: z.number()
      .int()
      .positive(),
  });

export const rejectAssignmentSchema =
  z.strictObject({
    expectedVersion: z.number()
      .int()
      .positive(),

    reasonCode: z.enum([
      "VOLUNTEER_DECLINED",
      "VOLUNTEER_UNAVAILABLE",
      "VEHICLE_BREAKDOWN",
      "OTHER",
    ]),
  });

export const cancelAssignmentSchema =
  z.strictObject({
    expectedVersion: z.number()
      .int()
      .positive(),

    reasonCode: z.enum([
      "VOLUNTEER_UNAVAILABLE",
      "VEHICLE_BREAKDOWN",
      "TRAFFIC_DISRUPTION",
      "NGO_UNAVAILABLE",
      "COORDINATOR_CANCELLED",
      "DEADLINE_EXCEEDED",
      "OTHER",
    ]),
  });

export type AcceptAssignmentInput = z.infer<
  typeof acceptAssignmentSchema
>;

export type RejectAssignmentInput = z.infer<
  typeof rejectAssignmentSchema
>;

export type CancelAssignmentInput = z.infer<
  typeof cancelAssignmentSchema
>;

export const fulfillmentSchema =
  z.strictObject({
    expectedVersion: z.number()
      .int()
      .positive(),
  });

export const reportExceptionSchema =
  z.strictObject({
    expectedVersion: z.number()
      .int()
      .positive(),

    reasonCode: z.enum([
      "VEHICLE_BREAKDOWN",
      "TRAFFIC_DISRUPTION",
      "NGO_UNAVAILABLE",
      "DEADLINE_EXCEEDED",
      "OTHER",
    ]),
  });

export type FulfillmentInput = z.infer<
  typeof fulfillmentSchema
>;

export type ReportExceptionInput = z.infer<
  typeof reportExceptionSchema
>;