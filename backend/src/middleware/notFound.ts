import type {
    Request,
    Response,
    NextFunction
} from "express";

import { AppError } from "../errors/AppError.js";

export function notFound(
    _req: Request,
    _res: Response,
    next: NextFunction
): void {
    next(new AppError("Route not found", 404));
}