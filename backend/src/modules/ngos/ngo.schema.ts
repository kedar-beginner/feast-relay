import { z } from "zod";

import { NGO_STATUSES } from "./ngo.types.js";

export const createNgoSchema = z.strictObject({
  name: z.string().trim().min(2).max(150),

  address: z.string().trim().min(5).max(300),

  latitude: z.number().min(-90).max(90),

  longitude: z.number().min(-180).max(180),

  totalCapacity: z.number().int().positive(),

  acceptedFoodTypes: z
    .array(z.enum(["VEG", "NON_VEG", "VEGAN"]))
    .min(1)
    .max(3)
    .refine(
      (types) => new Set(types).size === types.length,
      {
        message: "Duplicate food types are not allowed",
      },
    ),
});

export const updateNgoStatusSchema = z.strictObject({
  status: z.enum(NGO_STATUSES),
});

export const ngoQuerySchema = z.strictObject({
  available: z.enum(["true", "false"]).optional(),
});

export type CreateNgoInput = z.infer<
  typeof createNgoSchema
>;

export type UpdateNgoStatusInput = z.infer<
  typeof updateNgoStatusSchema
>;