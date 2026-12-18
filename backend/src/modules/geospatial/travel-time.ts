import {
    calculateRescueRouteDistance,
} from "./distance.js";

import {
    DEFAULT_TRAVEL_TIME_CONFIG,
    MINUTES_PER_HOUR,
} from "./travel-time.config.js";

import {
    parseTimestamp,
    MILLISECONDS_PER_MINUTE,
} from "../../utils/time.js";

import type {
    RescueTimeInput,
    RescueTimeEstimate,
    TravelTimeConfig,
    PrecomputedRescueTimeInput,
} from "./geospatial.types.js";

import type {
    VehicleType,
} from "../volunteers/volunteer.types.js";

export function estimateRoadDistanceKm(
    geographicalDistanceKm: number,
    multiplier: number =
        DEFAULT_TRAVEL_TIME_CONFIG.roadDistanceMultiplier,
): number {
    if (
        !Number.isFinite(geographicalDistanceKm) ||
        geographicalDistanceKm < 0
    ) {
        throw new RangeError(
            "Distance must be a non-negative finite number",
        );
    }

    if (
        !Number.isFinite(multiplier) ||
        multiplier < 1
    ) {
        throw new RangeError(
            "Road distance multiplier must be at least 1",
        );
    }

    return geographicalDistanceKm * multiplier;
}

export function calculateTravelTimeMinutes(
    roadDistanceKm: number,

    vehicleType: VehicleType,

    config: TravelTimeConfig =
        DEFAULT_TRAVEL_TIME_CONFIG,
): number {
    if (
        !Number.isFinite(roadDistanceKm) ||
        roadDistanceKm < 0
    ) {
        throw new RangeError(
            "Road distance must be a non-negative finite number",
        );
    }

    const speed = config.vehicleSpeedsKmph[vehicleType];

    if (!Number.isFinite(speed) || speed <= 0) {
        throw new RangeError(
            "Vehicle speed must be a positive finite number",
        );
    }

    return (
        (roadDistanceKm / speed) * MINUTES_PER_HOUR
    );
}

export function calculateWaitingTimeMinutes(
    arrivalTime: string,

    pickupAvailableAt: string,
): number {
    const arrivalMs = parseTimestamp(arrivalTime);

    const availableMs = parseTimestamp(
        pickupAvailableAt,
    );

    const waitingMs = Math.max(
        0,
        availableMs - arrivalMs,
    );

    return waitingMs / MILLISECONDS_PER_MINUTE;
}

export function estimateRescueTimeFromDistances(
    input: PrecomputedRescueTimeInput,

    config: TravelTimeConfig =
        DEFAULT_TRAVEL_TIME_CONFIG,
): RescueTimeEstimate {
    const currentTimeMs = parseTimestamp(
        input.currentTime,
    );

    const pickupAvailableMs = parseTimestamp(
        input.pickupAvailableAt,
    );

    const {
        pickupHandlingMinutes,
        deliveryHandlingMinutes,
        roadDistanceMultiplier,
    } = config;

    if (
        !Number.isFinite(pickupHandlingMinutes) ||
        pickupHandlingMinutes < 0 ||
        !Number.isFinite(deliveryHandlingMinutes) ||
        deliveryHandlingMinutes < 0
    ) {
        throw new RangeError(
            "Handling times must be non-negative finite numbers",
        );
    }

    // Step 1: Calculate geographical distances.

    const route = input.route;

    // Step 2: Estimate road distances.

    const roadToPickupKm = estimateRoadDistanceKm(
        route.volunteerToPickupKm,
        roadDistanceMultiplier,
    );

    const roadToNgoKm = estimateRoadDistanceKm(
        route.pickupToNgoKm,
        roadDistanceMultiplier,
    );

    // Step 3: Calculate travel durations.

    const volunteerToPickupMinutes =
        calculateTravelTimeMinutes(
            roadToPickupKm,
            input.vehicleType,
            config,
        );

    const pickupToNgoMinutes =
        calculateTravelTimeMinutes(
            roadToNgoKm,
            input.vehicleType,
            config,
        );

    // Step 4: Calculate pickup arrival.

    const pickupArrivalMs =
        currentTimeMs +
        Math.round(
            volunteerToPickupMinutes *
            MILLISECONDS_PER_MINUTE,
        );

    // Step 5: Determine when loading can begin.

    const pickupStartMs = Math.max(
        pickupArrivalMs,
        pickupAvailableMs,
    );

    const waitingMinutes =
        (pickupStartMs - pickupArrivalMs) /
        MILLISECONDS_PER_MINUTE;

    // Step 6: Calculate pickup completion.

    const pickupCompletedMs =
        pickupStartMs +
        Math.round(
            pickupHandlingMinutes *
            MILLISECONDS_PER_MINUTE,
        );

    // Step 7: Calculate NGO arrival.

    const ngoArrivalMs =
        pickupCompletedMs +
        Math.round(
            pickupToNgoMinutes *
            MILLISECONDS_PER_MINUTE,
        );

    // Step 8: Calculate final delivery completion.

    const deliveryCompletedMs =
        ngoArrivalMs +
        Math.round(
            deliveryHandlingMinutes *
            MILLISECONDS_PER_MINUTE,
        );

    const totalTravelMinutes =
        volunteerToPickupMinutes +
        pickupToNgoMinutes;

    const totalDurationMinutes =
        (deliveryCompletedMs - currentTimeMs) /
        MILLISECONDS_PER_MINUTE;

    return {
        geographicalDistanceKm:
            route.totalDistanceKm,

        estimatedRoadDistanceKm:
            roadToPickupKm + roadToNgoKm,

        volunteerToPickupMinutes,

        pickupToNgoMinutes,

        waitingMinutes,

        pickupHandlingMinutes,

        deliveryHandlingMinutes,

        totalTravelMinutes,

        totalDurationMinutes,

        pickupArrivalAt:
            new Date(pickupArrivalMs).toISOString(),

        pickupCompletedAt:
            new Date(pickupCompletedMs).toISOString(),

        ngoArrivalAt:
            new Date(ngoArrivalMs).toISOString(),

        deliveryCompletedAt:
            new Date(deliveryCompletedMs).toISOString(),
    };
}

export function estimateRescueTime(
    input: RescueTimeInput,

    config: TravelTimeConfig =
        DEFAULT_TRAVEL_TIME_CONFIG,
): RescueTimeEstimate {
    const route = calculateRescueRouteDistance(
        input.volunteer,
        input.pickup,
        input.ngo,
    );

    return estimateRescueTimeFromDistances(
        {
            route,

            vehicleType: input.vehicleType,

            currentTime: input.currentTime,

            pickupAvailableAt:
                input.pickupAvailableAt,
        },
        config,
    );
}