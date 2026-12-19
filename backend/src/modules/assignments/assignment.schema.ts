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