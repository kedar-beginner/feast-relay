import { z } from "zod";

import {
  DEFAULT_TOP_K,
  MAX_TOP_K,
} from "./matching.engine.js";

export const recommendationQuerySchema =
  z.strictObject({
    limit: z
      .string()
      .regex(
        /^[1-9]\d*$/,
        "Limit must be a positive integer",
      )
      .transform(Number)
      .pipe(
        z.number()
          .int()
          .min(1)
          .max(MAX_TOP_K),
      )
      .optional()
      .default(DEFAULT_TOP_K),
  });

export const recommendationParamsSchema =
  z.strictObject({
    id: z.string().trim().min(1).max(100),
  });

export type RecommendationQuery = z.infer<
  typeof recommendationQuerySchema
>;