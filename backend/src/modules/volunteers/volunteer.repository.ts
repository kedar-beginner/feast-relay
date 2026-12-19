import {
    InMemoryDatabase,
} from "../../database/in-memory.database.js";

import {
    AppError,
} from "../../errors/AppError.js";

import type {
    Volunteer,
} from "./volunteer.types.js";

export interface VolunteerRepository {

    create(
        volunteer: Volunteer
    ): Promise<Volunteer>;

    findById(
        id: string
    ): Promise<Volunteer | null>;

    findAll(): Promise<Volunteer[]>;

    findAvailable(): Promise<Volunteer[]>;

    update(
        volunteer: Volunteer
    ): Promise<Volunteer>;

    updateAvailability(
        id: string,
        status: "AVAILABLE" | "OFFLINE"
    ): Promise<Volunteer>;

    updateLocation(
        id: string,
        latitude: number,
        longitude: number
    ): Promise<Volunteer>;
}

export class InMemoryVolunteerRepository
    implements VolunteerRepository {

    constructor(
        private readonly database: InMemoryDatabase =
            new InMemoryDatabase(),
    ) {}

    private get volunteers(): Map<string, Volunteer> {
        return this.database.tables.volunteers;
    }

    async create(
        volunteer: Volunteer
    ): Promise<Volunteer> {

        if (this.volunteers.has(volunteer.id)) {
            throw new Error(
                "Volunteer already exists"
            );
        }

        this.volunteers.set(
            volunteer.id,
            structuredClone(volunteer)
        );

        return structuredClone(volunteer);
    }

    async findById(
        id: string
    ): Promise<Volunteer | null> {

        const volunteer = this.volunteers.get(id);

        return volunteer
            ? structuredClone(volunteer)
            : null;
    }

    async findAll(): Promise<Volunteer[]> {

        return Array.from(
            this.volunteers.values(),
            (volunteer) => structuredClone(volunteer)
        );
    }

    async findAvailable(): Promise<Volunteer[]> {

        return Array.from(this.volunteers.values())
            .filter(
                (volunteer) =>
                    volunteer.status === "AVAILABLE"
            )
            .map(
                (volunteer) =>
                    structuredClone(volunteer)
            );
    }

    async update(
        volunteer: Volunteer
    ): Promise<Volunteer> {

        const current = this.volunteers.get(
            volunteer.id
        );

        if (!current) {
            throw new Error(
                "Volunteer does not exist"
            );
        }

        if (
            (current.status === "ASSIGNED" ||
                current.status === "ON_DELIVERY") &&
            current.status !== volunteer.status
        ) {
            throw new AppError(
                "Cannot overwrite an active assignment",
                409
            );
        }

        this.volunteers.set(
            volunteer.id,
            structuredClone(volunteer)
        );

        return structuredClone(volunteer);
    }

    async updateAvailability(
        id: string,
        status: "AVAILABLE" | "OFFLINE"
    ): Promise<Volunteer> {

        const volunteer = this.volunteers.get(id);

        if (!volunteer) {
            throw new AppError(
                "Volunteer not found",
                404
            );
        }

        if (
            volunteer.status === "ASSIGNED" ||
            volunteer.status === "ON_DELIVERY"
        ) {
            throw new AppError(
                "Cannot change availability during an active assignment",
                409
            );
        }

        const updatedVolunteer: Volunteer = {
            ...volunteer,

            status,

            updatedAt: new Date().toISOString()
        };

        this.volunteers.set(
            id,
            updatedVolunteer
        );

        return structuredClone(updatedVolunteer);
    }

    async updateLocation(
        id: string,
        latitude: number,
        longitude: number
    ): Promise<Volunteer> {

        const volunteer = this.volunteers.get(id);

        if (!volunteer) {
            throw new AppError(
                "Volunteer not found",
                404
            );
        }

        const updatedVolunteer: Volunteer = {
            ...volunteer,

            latitude,
            longitude,

            updatedAt: new Date().toISOString()
        };

        this.volunteers.set(
            id,
            updatedVolunteer
        );

        return structuredClone(updatedVolunteer);
    }
}