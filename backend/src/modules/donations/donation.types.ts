export type FoodType = "VEG" | "NON_VEG" | "VEGAN";

export type DonationStatus =
    | "PENDING_APPROVAL"
    | "AVAILABLE"
    | "ASSIGNED"
    | "ACCEPTED"
    | "PICKED_UP"
    | "IN_TRANSIT"
    | "DELIVERED"
    | "EXPIRED"
    | "REJECTED"
    | "EXCEPTION";

export interface Donation {
    id: string;

    donorName: string;
    foodName: string;
    quantity: number;
    foodType: FoodType;

    pickupAddress: string;
    latitude: number;
    longitude: number;

    pickupAvailableAt: string;
    deliveryDeadline: string;

    status: DonationStatus;

    createdAt: string;
    updatedAt: string;
}