import type {
    Request,
    Response,
} from "express";

import type {
    RecoveryService,
} from "./recovery.service.js";

import type {
    RecoveryExecutionResult,
} from "./recovery.execution.js";

import {
    recoveryParamsSchema,
    recoveryBodySchema,
    recoveryQuerySchema,
} from "./recovery.schema.js";


const recoveryMessages: Record<
    RecoveryExecutionResult["outcome"],
    string
> = {
    RECOVERED:
        "Assignment recovered successfully",

    ALREADY_RECOVERED:
        "Replacement assignment already exists",

    SEARCH_SKIPPED:
        "Recovery search was skipped",

    STALE_ASSIGNMENT:
        "A newer assignment already exists",

    NO_REPLACEMENT_FOUND:
        "No suitable replacement found",

    FALLBACK_ONLY:
        "Only fallback candidates are available",
};


export class RecoveryController {

    constructor(
        private readonly service: RecoveryService,
    ) { }


    recoverAssignment = async (
        req: Request<{ id: string }>,

        res: Response,
    ): Promise<void> => {

        const paramsResult =
            recoveryParamsSchema.safeParse(
                req.params,
            );

        if (!paramsResult.success) {

            res.status(400).json({
                success: false,

                message: "Invalid assignment ID",

                errors: paramsResult.error.issues,
            });

            return;
        }

        const bodyResult =
            recoveryBodySchema.safeParse(
                req.body === undefined
                    ? {}
                    : req.body,
            );

        if (!bodyResult.success) {

            res.status(400).json({
                success: false,

                message: "Invalid recovery request body",

                errors: bodyResult.error.issues,
            });

            return;
        }

        const queryResult =
            recoveryQuerySchema.safeParse(
                req.query,
            );

        if (!queryResult.success) {

            res.status(400).json({
                success: false,

                message: "Invalid recovery query parameters",

                errors: queryResult.error.issues,
            });

            return;
        }

        const result =
            await this.service.recoverAssignment(
                paramsResult.data.id,
            );

        const statusCode =
            result.outcome === "RECOVERED"
                ? 201
                : 200;

        res.status(statusCode).json({
            success: true,

            message: recoveryMessages[result.outcome],

            data: result,
        });
    };
}