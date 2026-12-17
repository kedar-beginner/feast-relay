import { z } from "zod";

import { VEHICLE_TYPES } from "./volunteer.types.js";

export const updateVolunteerLocationSchema = z.strictObject({
    latitude: z.number().min(-90).max(90),

    longitude: z.number().min(-180).max(180)
});

export const createVolunteerSchema =
    updateVolunteerLocationSchema.extend({

        name: z
            .string()
            .trim()
            .min(2, "Name must contain at least 2 characters")
            .max(100),

        phone: z
            .string()
            .trim()
            .regex(
                /^[6-9]\d{9}$/,
                "Enter a valid 10-digit Indian mobile number"
            ),

        vehicleType: z.enum(VEHICLE_TYPES),

        capacity: z
            .number()
            .int()
            .positive("Capacity must be greater than zero")
    });

export const updateVolunteerAvailabilitySchema =
    z.strictObject({
        status: z.enum(["AVAILABLE", "OFFLINE"])
    });

export type CreateVolunteerInput = z.infer<
    typeof createVolunteerSchema
>;

export type UpdateVolunteerLocationInput = z.infer<
    typeof updateVolunteerLocationSchema
>;

export type UpdateVolunteerAvailabilityInput = z.infer<
    typeof updateVolunteerAvailabilitySchema
>;