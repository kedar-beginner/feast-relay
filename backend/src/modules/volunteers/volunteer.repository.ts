import type { Volunteer } from "./volunteer.types.js";

export interface VolunteerRepository {

    create(volunteer: Volunteer): Promise<Volunteer>;

    findById(id: string): Promise<Volunteer | null>;

    findAll(): Promise<Volunteer[]>;

    findAvailable(): Promise<Volunteer[]>;

    update(volunteer: Volunteer): Promise<Volunteer>;
}

export class InMemoryVolunteerRepository
    implements VolunteerRepository {

    private readonly volunteers = new Map<string, Volunteer>();

    async create(volunteer: Volunteer): Promise<Volunteer> {

        if (this.volunteers.has(volunteer.id)) {
            throw new Error("Volunteer already exists");
        }

        this.volunteers.set(volunteer.id, {
            ...volunteer
        });

        return { ...volunteer };
    }

    async findById(id: string): Promise<Volunteer | null> {

        const volunteer = this.volunteers.get(id);

        return volunteer ? { ...volunteer } : null;
    }

    async findAll(): Promise<Volunteer[]> {

        return Array.from(
            this.volunteers.values(),
            (volunteer) => ({ ...volunteer })
        );
    }

    async findAvailable(): Promise<Volunteer[]> {

        return Array.from(this.volunteers.values())
            .filter(
                (volunteer) => volunteer.status === "AVAILABLE"
            )
            .map(
                (volunteer) => ({ ...volunteer })
            );
    }

    async update(volunteer: Volunteer): Promise<Volunteer> {

        if (!this.volunteers.has(volunteer.id)) {
            throw new Error("Volunteer does not exist");
        }

        this.volunteers.set(volunteer.id, {
            ...volunteer
        });

        return { ...volunteer };
    }
}