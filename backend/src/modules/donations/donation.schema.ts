import { z } from "zod";

export const createDonationSchema = z
    .strictObject({
        donorName: z
            .string()
            .trim()
            .min(2, "Donor name must contain at least 2 characters")
            .max(100, "Donor name cannot exceed 100 characters"),

        foodName: z
            .string()
            .trim()
            .min(2, "Food name must contain at least 2 characters")
            .max(150, "Food name cannot exceed 150 characters"),

        quantity: z
            .number()
            .int("Quantity must be an integer")
            .positive("Quantity must be greater than zero"),

        foodType: z.enum(["VEG", "NON_VEG", "VEGAN"]),

        pickupAddress: z
            .string()
            .trim()
            .min(5, "Pickup address must contain at least 5 characters")
            .max(300, "Pickup address cannot exceed 300 characters"),

        latitude: z
            .number()
            .min(-90, "Latitude must be at least -90")
            .max(90, "Latitude cannot exceed 90"),

        longitude: z
            .number()
            .min(-180, "Longitude must be at least -180")
            .max(180, "Longitude cannot exceed 180"),

        pickupAvailableAt: z.iso.datetime({
            offset: true
        }),

        deliveryDeadline: z.iso.datetime({
            offset: true
        })
    })
    .refine(
        (data) => {
            return Date.parse(data.deliveryDeadline) > Date.now();
        },
        {
            message: "Delivery deadline must be in the future",
            path: ["deliveryDeadline"]
        }
    )
    .refine(
        (data) => {
            return (
                Date.parse(data.deliveryDeadline) >
                Date.parse(data.pickupAvailableAt)
            );
        },
        {
            message: "Delivery deadline must be after pickup availability",
            path: ["deliveryDeadline"]
        }
    );

export type CreateDonationInput = z.infer<
    typeof createDonationSchema
>;