import type {
    Request,
    Response,
    NextFunction
} from "express";

import { AppError } from "../errors/AppError.js";

export function errorHandler(
    error: unknown,
    _req: Request,
    res: Response,
    next: NextFunction
): void {

    if (res.headersSent) {
        next(error);
        return;
    }

    if (error instanceof AppError) {
        res.status(error.statusCode).json({
            success: false,
            message: error.message
        });

        return;
    }

    if (
        error instanceof SyntaxError &&
        "type" in error &&
        error.type === "entity.parse.failed"
    ) {
        res.status(400).json({
            success: false,
            message: "Invalid JSON request body"
        });

        return;
    }

    if (
        error instanceof Error &&
        "type" in error &&
        error.type === "entity.too.large"
    ) {
        res.status(413).json({
            success: false,
            message: "Request body is too large"
        });

        return;
    }

    console.error("Unexpected server error:", error);

    res.status(500).json({
        success: false,
        message: "Internal server error"
    });
}