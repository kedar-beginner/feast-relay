import type { Request, Response } from "express";

import type {
    VolunteerService
} from "./volunteer.service.js";

import {
    createVolunteerSchema,
    updateVolunteerAvailabilitySchema,
    updateVolunteerLocationSchema
} from "./volunteer.schema.js";

export class VolunteerController {

    private readonly service: VolunteerService;

    constructor(service: VolunteerService) {
        this.service = service;
    }

    createVolunteer = async (
        req: Request,
        res: Response
    ): Promise<void> => {

        const result = createVolunteerSchema.safeParse(req.body);

        if (!result.success) {
            res.status(400).json({
                success: false,
                message: "Invalid volunteer data",
                errors: result.error.issues
            });

            return;
        }

        const volunteer = await this.service.createVolunteer(
            result.data
        );

        res.status(201).json({
            success: true,
            message: "Volunteer registered successfully",
            data: volunteer
        });
    };

    getAllVolunteers = async (
        req: Request,
        res: Response
    ): Promise<void> => {

        const volunteers = req.query.available === "true"
            ? await this.service.getAvailableVolunteers()
            : await this.service.getAllVolunteers();

        res.status(200).json({
            success: true,
            count: volunteers.length,
            data: volunteers
        });
    };

    getVolunteerById = async (
        req: Request<{ id: string }>,
        res: Response
    ): Promise<void> => {

        const volunteer = await this.service.getVolunteerById(
            req.params.id
        );

        res.status(200).json({
            success: true,
            data: volunteer
        });
    };

    updateAvailability = async (
        req: Request<{ id: string }>,
        res: Response
    ): Promise<void> => {

        const result =
            updateVolunteerAvailabilitySchema.safeParse(req.body);

        if (!result.success) {
            res.status(400).json({
                success: false,
                message: "Invalid availability status",
                errors: result.error.issues
            });

            return;
        }

        const volunteer = await this.service.updateAvailability(
            req.params.id,
            result.data
        );

        res.status(200).json({
            success: true,
            message: "Availability updated",
            data: volunteer
        });
    };

    updateLocation = async (
        req: Request<{ id: string }>,
        res: Response
    ): Promise<void> => {

        const result =
            updateVolunteerLocationSchema.safeParse(req.body);

        if (!result.success) {
            res.status(400).json({
                success: false,
                message: "Invalid location",
                errors: result.error.issues
            });

            return;
        }

        const volunteer = await this.service.updateLocation(
            req.params.id,
            result.data
        );

        res.status(200).json({
            success: true,
            message: "Location updated",
            data: volunteer
        });
    };
}