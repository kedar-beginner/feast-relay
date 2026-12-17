export const VEHICLE_TYPES = [
    "BICYCLE",
    "BIKE",
    "CAR",
    "VAN",
    "TRUCK"
] as const;

export type VehicleType = typeof VEHICLE_TYPES[number];

export type VolunteerStatus =
    | "OFFLINE"
    | "AVAILABLE"
    | "ASSIGNED"
    | "ON_DELIVERY";

export interface Volunteer {
    id: string;

    name: string;
    phone: string;

    vehicleType: VehicleType;
    capacity: number;

    latitude: number;
    longitude: number;

    status: VolunteerStatus;

    createdAt: string;
    updatedAt: string;
}