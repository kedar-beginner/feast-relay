import type { Donation } from "./donation.types.js";

export interface DonationRepository {
    create(donation: Donation): Promise<Donation>;

    findById(id: string): Promise<Donation | null>;

    findAll(): Promise<Donation[]>;
}

export class InMemoryDonationRepository
    implements DonationRepository {

    private readonly donations = new Map<string, Donation>();

    async create(donation: Donation): Promise<Donation> {
        if (this.donations.has(donation.id)) {
            throw new Error("Donation already exists");
        }

        this.donations.set(donation.id, { ...donation });

        return { ...donation };
    }

    async findById(id: string): Promise<Donation | null> {
        const donation = this.donations.get(id);

        if (!donation) {
            return null;
        }

        return { ...donation };
    }

    async findAll(): Promise<Donation[]> {
        return Array.from(
            this.donations.values(),
            (donation) => ({ ...donation })
        );
    }
}