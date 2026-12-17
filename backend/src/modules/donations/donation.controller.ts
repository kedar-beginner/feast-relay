import type { Request, Response } from "express";

import type { DonationService } from "./donation.service.js";

import { createDonationSchema } from "./donation.schema.js";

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
        _req: Request,
        res: Response
    ): Promise<void> => {

        const donations = await this.service.getAllDonations();

        res.status(200).json({
            success: true,
            count: donations.length,
            data: donations
        });
    };

    getDonationById = async (
        req: Request<{ id: string }>,
        res: Response
    ): Promise<void> => {

        const { id } = req.params;

        const donation = await this.service.getDonationById(id);

        if (!donation) {
            res.status(404).json({
                success: false,
                message: "Donation not found"
            });

            return;
        }

        res.status(200).json({
            success: true,
            data: donation
        });
    };
}