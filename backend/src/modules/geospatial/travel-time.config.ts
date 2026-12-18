import type {
  TravelTimeConfig,
} from "./geospatial.types.js";

export const DEFAULT_TRAVEL_TIME_CONFIG: TravelTimeConfig = {
  vehicleSpeedsKmph: {
    BICYCLE: 12,
    BIKE: 30,
    CAR: 25,
    VAN: 22,
    TRUCK: 18,
  },

  roadDistanceMultiplier: 1.3,

  pickupHandlingMinutes: 5,

  deliveryHandlingMinutes: 5,
};

export const MINUTES_PER_HOUR = 60;

export const MILLISECONDS_PER_MINUTE = 60_000;