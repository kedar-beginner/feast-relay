import type {
    VehicleType,
} from "../volunteers/volunteer.types.js";

export interface Coordinates {
    readonly latitude: number;
    readonly longitude: number;
}

export interface RescueRouteDistance {
    volunteerToPickupKm: number;
    pickupToNgoKm: number;
    totalDistanceKm: number;
}

export interface TravelTimeConfig {
    readonly vehicleSpeedsKmph: Readonly<
        Record<VehicleType, number>
    >;

    readonly roadDistanceMultiplier: number;

    readonly pickupHandlingMinutes: number;

    readonly deliveryHandlingMinutes: number;
}

export interface RescueTimeInput {
    readonly volunteer: Coordinates;

    readonly pickup: Coordinates;

    readonly ngo: Coordinates;

    readonly vehicleType: VehicleType;

    readonly currentTime: string;

    readonly pickupAvailableAt: string;
}

export interface RescueTimeEstimate {
    geographicalDistanceKm: number;

    estimatedRoadDistanceKm: number;

    volunteerToPickupMinutes: number;

    pickupToNgoMinutes: number;

    waitingMinutes: number;

    pickupHandlingMinutes: number;

    deliveryHandlingMinutes: number;

    totalTravelMinutes: number;

    totalDurationMinutes: number;

    pickupArrivalAt: string;

    pickupCompletedAt: string;

    ngoArrivalAt: string;

    deliveryCompletedAt: string;
}

export const DELIVERY_RISK_LEVELS = [
    "LOW",
    "MODERATE",
    "HIGH",
    "CRITICAL",
    "INFEASIBLE",
] as const;

export type DeliveryRiskLevel =
    (typeof DELIVERY_RISK_LEVELS)[number];

export interface DeliveryRiskConfig {
    readonly minimumBufferMinutes: number;

    readonly proportionalBuffer: number;

    readonly lowRiskCoverage: number;

    readonly highRiskCoverage: number;
}

export interface DeliveryRiskInput {
    readonly currentTime: string;

    readonly deliveryDeadline: string;

    readonly deliveryCompletedAt: string;
}

export interface DeliveryRiskAssessment {
    isFeasible: boolean;

    meetsRequiredBuffer: boolean;

    requiresIntervention: boolean;

    estimatedDurationMinutes: number;

    timeUntilDeadlineMinutes: number;

    slackMinutes: number;

    relativeSlack: number | null;

    requiredBufferMinutes: number;

    bufferCoverageRatio: number;

    riskLevel: DeliveryRiskLevel;

    riskScore: number;
}

export interface PrecomputedRescueTimeInput {
    readonly route: RescueRouteDistance;

    readonly vehicleType: VehicleType;

    readonly currentTime: string;

    readonly pickupAvailableAt: string;
}