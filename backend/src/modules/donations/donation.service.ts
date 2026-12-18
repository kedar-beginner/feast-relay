import { randomUUID } from "node:crypto";

import type { Donation } from "./donation.types.js";

import type { CreateDonationInput } from "./donation.schema.js";

import type { DonationRepository } from "./donation.repository.js";

import { AppError } from "../../errors/AppError.js";

import {
    isDonationExpired,
    validateDonationTransition,
} from "./donation.lifecycle.js";

export class DonationService {
    private readonly repository: DonationRepository;

    constructor(repository: DonationRepository) {
        this.repository = repository;
    }

    async createDonation(
        input: CreateDonationInput
    ): Promise<Donation> {

        const now = new Date().toISOString();

        const donation: Donation = {
            ...input,

            id: randomUUID(),

            status: "PENDING_APPROVAL",

            createdAt: now,
            updatedAt: now
        };

        return this.repository.create(donation);
    }

    async getDonationById(
        id: string
    ): Promise<Donation | null> {

        return this.repository.findById(id);
    }

    async getAllDonations(): Promise<Donation[]> {

        return this.repository.findAll();
    }

    async getAvailableDonations(
        currentTime: string = new Date().toISOString(),
    ): Promise<Donation[]> {
        return this.repository.findAvailable(
            currentTime,
        );
    }

    async approveDonation(
        id: string,
    ): Promise<Donation> {
        return this.reviewDonation(
            id,
            "AVAILABLE",
        );
    }

    async rejectDonation(
        id: string,
    ): Promise<Donation> {
        return this.reviewDonation(
            id,
            "REJECTED",
        );
    }

    private async reviewDonation(
        id: string,

        decision: "AVAILABLE" | "REJECTED",
    ): Promise<Donation> {
        const donation =
            await this.repository.findById(id);

        if (!donation) {
            throw new AppError(
                "Donation not found",
                404,
            );
        }

        validateDonationTransition(
            donation.status,
            decision,
        );

        if (donation.status !== "PENDING_APPROVAL") {
            throw new AppError(
                "Only pending donations can be reviewed",
                409,
            );
        }

        const currentTime = new Date().toISOString();

        if (
            isDonationExpired(donation, currentTime)
        ) {
            await this.repository
                .updateStatusIfCurrent(
                    id,
                    "PENDING_APPROVAL",
                    "EXPIRED",
                    currentTime,
                );

            throw new AppError(
                "Donation deadline has already passed",
                409,
            );
        }

        const updatedDonation =
            await this.repository
                .updateStatusIfCurrent(
                    id,
                    "PENDING_APPROVAL",
                    decision,
                    currentTime,
                );

        if (!updatedDonation) {
            throw new AppError(
                "Donation state changed during review",
                409,
            );
        }

        return updatedDonation;
    }
}