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