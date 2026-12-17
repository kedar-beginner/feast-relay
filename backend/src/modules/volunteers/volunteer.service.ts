import { randomUUID } from "node:crypto";

import { AppError } from "../../errors/AppError.js";

import type { Volunteer } from "./volunteer.types.js";

import type {
    CreateVolunteerInput,
    UpdateVolunteerLocationInput,
    UpdateVolunteerAvailabilityInput
} from "./volunteer.schema.js";

import type {
    VolunteerRepository
} from "./volunteer.repository.js";

export class VolunteerService {

    private readonly repository: VolunteerRepository;

    constructor(repository: VolunteerRepository) {
        this.repository = repository;
    }

    async createVolunteer(
        input: CreateVolunteerInput
    ): Promise<Volunteer> {

        const now = new Date().toISOString();

        const volunteer: Volunteer = {
            ...input,

            id: randomUUID(),

            status: "OFFLINE",

            createdAt: now,
            updatedAt: now
        };

        return this.repository.create(volunteer);
    }

    async getVolunteerById(id: string): Promise<Volunteer> {

        const volunteer = await this.repository.findById(id);

        if (!volunteer) {
            throw new AppError("Volunteer not found", 404);
        }

        return volunteer;
    }

    async getAllVolunteers(): Promise<Volunteer[]> {

        return this.repository.findAll();
    }

    async getAvailableVolunteers(): Promise<Volunteer[]> {

        return this.repository.findAvailable();
    }

    async updateAvailability(
        id: string,
        input: UpdateVolunteerAvailabilityInput
    ): Promise<Volunteer> {

        const volunteer = await this.getVolunteerById(id);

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

            status: input.status,

            updatedAt: new Date().toISOString()
        };

        return this.repository.update(updatedVolunteer);
    }

    async updateLocation(
        id: string,
        input: UpdateVolunteerLocationInput
    ): Promise<Volunteer> {

        const volunteer = await this.getVolunteerById(id);

        const updatedVolunteer: Volunteer = {
            ...volunteer,

            latitude: input.latitude,
            longitude: input.longitude,

            updatedAt: new Date().toISOString()
        };

        return this.repository.update(updatedVolunteer);
    }
}