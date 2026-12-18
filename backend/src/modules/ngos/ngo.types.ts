import type { FoodType } from "../donations/donation.types.js";

export const NGO_STATUSES = [
  "ACTIVE",
  "INACTIVE",
] as const;

export type NgoStatus = (typeof NGO_STATUSES)[number];

export interface Ngo {
  id: string;

  name: string;
  address: string;

  latitude: number;
  longitude: number;

  totalCapacity: number;
  reservedCapacity: number;
  receivedQuantity: number;

  acceptedFoodTypes: FoodType[];

  status: NgoStatus;

  createdAt: string;
  updatedAt: string;
}

export interface NgoWithCapacity extends Ngo {
  remainingCapacity: number;
}