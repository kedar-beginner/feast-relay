import type {
    Request,
    Response,
} from "express";

import type {
    AssignmentService,
} from "./assignment.service.js";

import {
    createAssignmentSchema,
} from "./assignment.schema.js";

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
}