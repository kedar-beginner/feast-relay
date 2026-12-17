import { randomUUID } from "node:crypto";

import type { Donation } from "./donation.types.js";

import type { CreateDonationInput } from "./donation.schema.js";

import type { DonationRepository } from "./donation.repository.js";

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
}