import type {
  Request,
  Response,
} from "express";

import type {
  MatchingService,
} from "./matching.service.js";

import {
  recommendationParamsSchema,
  recommendationQuerySchema,
} from "./matching.schema.js";

export class MatchingController {
  constructor(
    private readonly service: MatchingService,
  ) {}

  getRecommendations = async (
    req: Request<{ id: string }>,

    res: Response,
  ): Promise<void> => {
    const params =
      recommendationParamsSchema.safeParse(
        req.params,
      );

    if (!params.success) {
      res.status(400).json({
        success: false,

        message: "Invalid donation ID",

        errors: params.error.issues,
      });

      return;
    }

    const query =
      recommendationQuerySchema.safeParse(
        req.query,
      );

    if (!query.success) {
      res.status(400).json({
        success: false,

        message:
          "Invalid recommendation parameters",

        errors: query.error.issues,
      });

      return;
    }

    const result =
      await this.service.getRecommendations(
        params.data.id,

        query.data.limit,
      );

    res.set("Cache-Control", "no-store");

    res.status(200).json({
      success: true,

      data: result,
    });
  };
}