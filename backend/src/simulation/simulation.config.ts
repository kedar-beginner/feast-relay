import { z } from "zod";


const positiveIntegerRangeSchema = z.strictObject({

    min: z.number()
        .int()
        .positive()
        .max(1000000),

    max: z.number()
        .int()
        .positive()
        .max(1000000),

}).refine(
    (range) => range.min <= range.max,

    {
        message: "Minimum cannot exceed maximum",
    },
);


const probabilitySchema = z.number()
    .min(0)
    .max(1);


export const simulationConfigSchema = z.strictObject({

    name: z.string()
        .trim()
        .min(1)
        .max(100),

    seed: z.number()
        .int()
        .min(0)
        .max(0xffffffff),

    startTime: z.iso.datetime({
        offset: true,
    }),

    donationCount: z.number()
        .int()
        .positive()
        .max(10000),

    volunteerCount: z.number()
        .int()
        .positive()
        .max(10000),

    ngoCount: z.number()
        .int()
        .positive()
        .max(1000),

    simulationDurationMinutes: z.number()
        .int()
        .positive()
        .max(1440),

    donationQuantity:
        positiveIntegerRangeSchema,

    volunteerCapacity:
        positiveIntegerRangeSchema,

    ngoCapacity:
        positiveIntegerRangeSchema,

    deliveryWindowMinutes:
        positiveIntegerRangeSchema,

    geography: z.strictObject({

        centerLatitude: z.number()
            .min(-90)
            .max(90),

        centerLongitude: z.number()
            .min(-180)
            .max(180),

        radiusKm: z.number()
            .positive()
            .max(100),
    }),

    disruption: z.strictObject({

        probability:
            probabilitySchema,

        rejectionWeight:
            probabilitySchema,

        timeoutWeight:
            probabilitySchema,

        vehicleBreakdownWeight:
            probabilitySchema,

        ngoUnavailableWeight:
            probabilitySchema,

        trafficDisruptionWeight:
            probabilitySchema,

    }).refine(
        (disruption) => {

            const total =
                disruption.rejectionWeight +
                disruption.timeoutWeight +
                disruption.vehicleBreakdownWeight +
                disruption.ngoUnavailableWeight +
                disruption.trafficDisruptionWeight;

            return Math.abs(total - 1) < 1e-9;
        },

        {
            message:
                "Disruption weights must sum to 1",
        },
    ),
});


export type SimulationConfig =
    z.infer<typeof simulationConfigSchema>;


export function validateSimulationConfig(
    input: unknown,
): SimulationConfig {

    return simulationConfigSchema.parse(input);
}