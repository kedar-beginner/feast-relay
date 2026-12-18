export interface Coordinates {
  readonly latitude: number;
  readonly longitude: number;
}

export interface RescueRouteDistance {
  volunteerToPickupKm: number;
  pickupToNgoKm: number;
  totalDistanceKm: number;
}