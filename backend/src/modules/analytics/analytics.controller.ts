import type {
    Request,
    Response,
} from "express";

import { z } from "zod";

import type {
    AnalyticsService,
} from "./analytics.service.js";


const analyticsQuerySchema = z.strictObject({});


export class AnalyticsController {

    constructor(
        private readonly service: AnalyticsService,
    ) { }


    getRecoveryAnalytics = async (
        req: Request,

        res: Response,
    ): Promise<void> => {

        const queryResult =
            analyticsQuerySchema.safeParse(
                req.query,
            );

        if (!queryResult.success) {

            res.status(400).json({

                success: false,

                message:
                    "Invalid analytics query parameters",

                errors:
                    queryResult.error.issues,
            });

            return;
        }

        const report =
            await this.service.getRecoveryAnalytics();

        res.setHeader(
            "Cache-Control",
            "no-store",
        );

        res.status(200).json({

            success: true,

            message:
                "Recovery analytics retrieved successfully",

            data: report,
        });
    };
}