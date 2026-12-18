import type {
    Donation,
    DonationStatus,
} from "./donation.types.js";

import {
    isDonationAvailableForMatching,
    isDonationExpired,
    validateDonationTransition,
} from "./donation.lifecycle.js";

export interface DonationRepository {
    create(donation: Donation): Promise<Donation>;

    findAll(): Promise<Donation[]>;

    findById(id: string): Promise<Donation | null>;

    findAvailable(
        currentTime: string,
    ): Promise<Donation[]>;

    updateStatusIfCurrent(
        id: string,

        expectedStatus: DonationStatus,

        nextStatus: DonationStatus,

        currentTime: string,
    ): Promise<Donation | null>;
}

export class InMemoryDonationRepository
    implements DonationRepository {
    private donations = new Map<string, Donation>();

    async create(
        donation: Donation,
    ): Promise<Donation> {
        if (this.donations.has(donation.id)) {
            throw new Error("Donation already exists");
        }

        this.donations.set(
            donation.id,
            structuredClone(donation),
        );

        return structuredClone(donation);
    }

    async findAll(): Promise<Donation[]> {
        return Array.from(this.donations.values())
            .map((donation) => structuredClone(donation));
    }

    async findById(
        id: string,
    ): Promise<Donation | null> {
        const donation = this.donations.get(id);

        return donation
            ? structuredClone(donation)
            : null;
    }

    async findAvailable(
        currentTime: string,
    ): Promise<Donation[]> {
        return Array.from(this.donations.values())
            .filter((donation) =>
                isDonationAvailableForMatching(
                    donation,
                    currentTime,
                ),
            )
            .map((donation) => structuredClone(donation));
    }

    async updateStatusIfCurrent(
        id: string,

        expectedStatus: DonationStatus,

        nextStatus: DonationStatus,

        currentTime: string,
    ): Promise<Donation | null> {
        const donation = this.donations.get(id);

        if (!donation) {
            return null;
        }

        if (donation.status !== expectedStatus) {
            return null;
        }

        validateDonationTransition(
            donation.status,
            nextStatus,
        );

        if (
            (nextStatus === "AVAILABLE" ||
                nextStatus === "ASSIGNED") &&
            isDonationExpired(donation, currentTime)
        ) {
            return null;
        }

        if (
            nextStatus === "EXPIRED" &&
            !isDonationExpired(donation, currentTime)
        ) {
            return null;
        }

        const updatedDonation: Donation = {
            ...donation,

            status: nextStatus,

            updatedAt: currentTime,
        };

        this.donations.set(id, updatedDonation);

        return structuredClone(updatedDonation);
    }
}