import { AppError } from "../../errors/AppError.js";

import type { Request, Response } from "express";

import { z } from "zod";

import type { DonationService } from "./donation.service.js";

import { createDonationSchema } from "./donation.schema.js";

const donationQuerySchema = z.strictObject({
    available: z.enum(["true", "false"]).optional(),
});

export class DonationController {
    private readonly service: DonationService;

    constructor(service: DonationService) {
        this.service = service;
    }

    createDonation = async (
        req: Request,
        res: Response
    ): Promise<void> => {

        const result = createDonationSchema.safeParse(req.body);

        if (!result.success) {
            res.status(400).json({
                success: false,
                message: "Invalid donation data",
                errors: result.error.issues
            });

            return;
        }

        const donation = await this.service.createDonation(
            result.data
        );

        res.status(201).json({
            success: true,
            message: "Donation created successfully",
            data: donation
        });
    };

    getAllDonations = async (
        req: Request,
        res: Response,
    ): Promise<void> => {
        const result = donationQuerySchema.safeParse(
            req.query,
        );

        if (!result.success) {
            res.status(400).json({
                success: false,
                message: "Invalid query parameters",
                errors: result.error.issues,
            });

            return;
        }

        const donations =
            result.data.available === "true"
                ? await this.service
                    .getAvailableDonations()
                : await this.service
                    .getAllDonations();

        res.status(200).json({
            success: true,

            count: donations.length,

            data: donations,
        });
    };

    getDonationById = async (
        req: Request<{ id: string }>,
        res: Response
    ): Promise<void> => {

        const { id } = req.params;

        const donation = await this.service.getDonationById(id);

        if (!donation) {
            throw new AppError("Donation not found", 404);
        }

        res.status(200).json({
            success: true,
            data: donation
        });
    };

    approveDonation = async (
        req: Request<{ id: string }>,
        res: Response,
    ): Promise<void> => {
        const donation =
            await this.service.approveDonation(
                req.params.id,
            );

        res.status(200).json({
            success: true,

            message: "Donation approved successfully",

            data: donation,
        });
    };

    rejectDonation = async (
        req: Request<{ id: string }>,
        res: Response,
    ): Promise<void> => {
        const donation =
            await this.service.rejectDonation(
                req.params.id,
            );

        res.status(200).json({
            success: true,

            message: "Donation rejected successfully",

            data: donation,
        });
    };
}