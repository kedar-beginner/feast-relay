import type {
    Request,
    Response,
} from "express";

import type {
    AssignmentService,
} from "./assignment.service.js";

import {
    createAssignmentSchema,
    acceptAssignmentSchema,
    rejectAssignmentSchema,
    cancelAssignmentSchema,
} from "./assignment.schema.js";

import {
    fulfillmentSchema,
    reportExceptionSchema,
} from "./assignment.schema.js";

import type {
    FulfillmentAction,
} from "./assignment.types.js";

import type {
    FulfillmentCommand,
} from "./assignment.fulfillment.js";

export class AssignmentController {
    constructor(
        private readonly service:
            AssignmentService,
    ) { }

    createAssignment = async (
        req: Request,

        res: Response,
    ): Promise<void> => {
        const result =
            createAssignmentSchema.safeParse(
                req.body,
            );

        if (!result.success) {
            res.status(400).json({
                success: false,

                message: "Invalid assignment data",

                errors: result.error.issues,
            });

            return;
        }

        const idempotencyKey = req.get(
            "Idempotency-Key",
        );

        const assignment =
            await this.service.createAssignment(
                result.data,

                idempotencyKey,
            );

        res.status(201).json({
            success: true,

            message:
                "Rescue assignment created successfully",

            data: assignment,
        });
    };

    getAllAssignments = async (
        _req: Request,

        res: Response,
    ): Promise<void> => {
        const assignments =
            await this.service.getAllAssignments();

        res.status(200).json({
            success: true,

            count: assignments.length,

            data: assignments,
        });
    };

    getAssignmentById = async (
        req: Request<{ id: string }>,

        res: Response,
    ): Promise<void> => {
        const assignment =
            await this.service.getAssignmentById(
                req.params.id,
            );

        res.status(200).json({
            success: true,

            data: assignment,
        });
    };

    acceptAssignment = async (
        req: Request<{ id: string }>,

        res: Response,
    ): Promise<void> => {
        const result =
            acceptAssignmentSchema.safeParse(
                req.body,
            );

        if (!result.success) {
            res.status(400).json({
                success: false,

                message: "Invalid acceptance request",

                errors: result.error.issues,
            });

            return;
        }

        const assignment =
            await this.service.acceptAssignment(
                req.params.id,

                result.data,
            );

        res.status(200).json({
            success: true,

            message: "Assignment accepted successfully",

            data: assignment,
        });
    };

    rejectAssignment = async (
        req: Request<{ id: string }>,

        res: Response,
    ): Promise<void> => {
        const result =
            rejectAssignmentSchema.safeParse(
                req.body,
            );

        if (!result.success) {
            res.status(400).json({
                success: false,

                message: "Invalid rejection request",

                errors: result.error.issues,
            });

            return;
        }

        const assignment =
            await this.service.rejectAssignment(
                req.params.id,

                result.data,
            );

        res.status(200).json({
            success: true,

            message:
                "Assignment rejected and resources released",

            data: assignment,
        });
    };

    cancelAssignment = async (
        req: Request<{ id: string }>,

        res: Response,
    ): Promise<void> => {
        const result =
            cancelAssignmentSchema.safeParse(
                req.body,
            );

        if (!result.success) {
            res.status(400).json({
                success: false,

                message: "Invalid cancellation request",

                errors: result.error.issues,
            });

            return;
        }

        const assignment =
            await this.service.cancelAssignment(
                req.params.id,

                result.data,
            );

        res.status(200).json({
            success: true,

            message:
                "Assignment cancelled and resources released",

            data: assignment,
        });
    };

    processTimeouts = async (
        _req: Request,

        res: Response,
    ): Promise<void> => {
        const result =
            await this.service
                .processAcceptanceTimeouts();

        res.status(200).json({
            success: true,

            message:
                "Assignment timeouts processed",

            data: result,
        });
    };

    createFulfillmentHandler(
        action: FulfillmentAction,
    ) {
        return async (
            req: Request<{ id: string }>,

            res: Response,
        ): Promise<void> => {
            let command: FulfillmentCommand;

            if (action === "REPORT_EXCEPTION") {
                const result =
                    reportExceptionSchema.safeParse(
                        req.body,
                    );

                if (!result.success) {
                    res.status(400).json({
                        success: false,

                        message: "Invalid exception report",

                        errors: result.error.issues,
                    });

                    return;
                }

                command = {
                    action,

                    input: result.data,
                };
            } else {
                const result =
                    fulfillmentSchema.safeParse(
                        req.body,
                    );

                if (!result.success) {
                    res.status(400).json({
                        success: false,

                        message: "Invalid fulfillment request",

                        errors: result.error.issues,
                    });

                    return;
                }

                command = {
                    action,

                    input: result.data,
                };
            }

            const assignment =
                await this.service.fulfillAssignment(
                    req.params.id,

                    command,
                );

            res.status(200).json({
                success: true,

                message:
                    "Assignment updated successfully",

                data: assignment,
            });
        };
    }
}