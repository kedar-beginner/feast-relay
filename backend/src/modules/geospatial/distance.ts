import {
  EARTH_RADIUS_KM,
  MIN_LATITUDE,
  MAX_LATITUDE,
  MIN_LONGITUDE,
  MAX_LONGITUDE,
} from "./geospatial.constants.js";

import type {
  Coordinates,
  RescueRouteDistance,
} from "./geospatial.types.js";

export function degreesToRadians(
  degrees: number,
): number {
  return degrees * (Math.PI / 180);
}

export function isValidCoordinates(
  coordinates: Coordinates,
): boolean {
  const { latitude, longitude } = coordinates;

  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= MIN_LATITUDE &&
    latitude <= MAX_LATITUDE &&
    longitude >= MIN_LONGITUDE &&
    longitude <= MAX_LONGITUDE
  );
}

export function calculateDistanceKm(
  from: Coordinates,
  to: Coordinates,
): number {
  if (
    !isValidCoordinates(from) ||
    !isValidCoordinates(to)
  ) {
    throw new RangeError(
      "Invalid geographical coordinates",
    );
  }

  const latitude1 = degreesToRadians(from.latitude);

  const latitude2 = degreesToRadians(to.latitude);

  const deltaLatitude = degreesToRadians(
    to.latitude - from.latitude,
  );

  const deltaLongitude = degreesToRadians(
    to.longitude - from.longitude,
  );

  const a =
    Math.sin(deltaLatitude / 2) ** 2 +
    Math.cos(latitude1) *
      Math.cos(latitude2) *
      Math.sin(deltaLongitude / 2) ** 2;

  const normalizedA = Math.min(1, Math.max(0, a));

  const centralAngle =
    2 *
    Math.atan2(
      Math.sqrt(normalizedA),
      Math.sqrt(1 - normalizedA),
    );

  return EARTH_RADIUS_KM * centralAngle;
}

export function calculateRescueRouteDistance(
  volunteer: Coordinates,
  pickup: Coordinates,
  ngo: Coordinates,
): RescueRouteDistance {
  const volunteerToPickupKm = calculateDistanceKm(
    volunteer,
    pickup,
  );

  const pickupToNgoKm = calculateDistanceKm(
    pickup,
    ngo,
  );

  return {
    volunteerToPickupKm,
    pickupToNgoKm,
    totalDistanceKm:
      volunteerToPickupKm + pickupToNgoKm,
  };
}