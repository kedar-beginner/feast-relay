import test from "node:test";
import assert from "node:assert/strict";

import {
  degreesToRadians,
  isValidCoordinates,
  calculateDistanceKm,
  calculateRescueRouteDistance,
} from "../src/modules/geospatial/distance.js";

import {
  EARTH_RADIUS_KM,
} from "../src/modules/geospatial/geospatial.constants.js";

const guwahati = {
  latitude: 26.1445,
  longitude: 91.7362,
};

const delhi = {
  latitude: 28.6139,
  longitude: 77.209,
};

const origin = {
  latitude: 0,
  longitude: 0,
};

function assertApproximatelyEqual(
  actual: number,
  expected: number,
  tolerance: number = 0.000001,
): void {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `Expected ${expected}, received ${actual}`,
  );
}

test("converts zero degrees into radians", () => {
  assert.equal(degreesToRadians(0), 0);
});

test("converts 180 degrees into pi radians", () => {
  assertApproximatelyEqual(
    degreesToRadians(180),
    Math.PI,
  );
});

test("converts 90 degrees into pi divided by two", () => {
  assertApproximatelyEqual(
    degreesToRadians(90),
    Math.PI / 2,
  );
});

test("accepts valid geographical coordinates", () => {
  assert.equal(isValidCoordinates(guwahati), true);
});

test("accepts boundary coordinates", () => {
  assert.equal(
    isValidCoordinates({
      latitude: 90,
      longitude: 180,
    }),
    true,
  );

  assert.equal(
    isValidCoordinates({
      latitude: -90,
      longitude: -180,
    }),
    true,
  );
});

test("rejects invalid latitude", () => {
  assert.equal(
    isValidCoordinates({
      latitude: 91,
      longitude: 50,
    }),
    false,
  );
});

test("rejects invalid longitude", () => {
  assert.equal(
    isValidCoordinates({
      latitude: 30,
      longitude: -181,
    }),
    false,
  );
});

test("rejects NaN coordinates", () => {
  assert.equal(
    isValidCoordinates({
      latitude: NaN,
      longitude: 45,
    }),
    false,
  );
});

test("rejects infinite coordinates", () => {
  assert.equal(
    isValidCoordinates({
      latitude: 30,
      longitude: Infinity,
    }),
    false,
  );
});

test("distance between identical points is zero", () => {
  const distance = calculateDistanceKm(
    guwahati,
    guwahati,
  );

  assert.equal(distance, 0);
});

test("distance is symmetric", () => {
  const forward = calculateDistanceKm(
    guwahati,
    delhi,
  );

  const backward = calculateDistanceKm(
    delhi,
    guwahati,
  );

  assertApproximatelyEqual(forward, backward);
});

test("one degree at the equator is about 111.195 km", () => {
  const distance = calculateDistanceKm(
    origin,
    {
      latitude: 0,
      longitude: 1,
    },
  );

  assertApproximatelyEqual(
    distance,
    111.1949266,
    0.0001,
  );
});

test("one degree of latitude is about 111.195 km", () => {
  const distance = calculateDistanceKm(
    origin,
    {
      latitude: 1,
      longitude: 0,
    },
  );

  assertApproximatelyEqual(
    distance,
    111.1949266,
    0.0001,
  );
});

test("calculates quarter of Earth's circumference", () => {
  const distance = calculateDistanceKm(
    origin,
    {
      latitude: 90,
      longitude: 0,
    },
  );

  const expected = (Math.PI * EARTH_RADIUS_KM) / 2;

  assertApproximatelyEqual(distance, expected);
});

test("calculates distance between antipodal points", () => {
  const distance = calculateDistanceKm(
    origin,
    {
      latitude: 0,
      longitude: 180,
    },
  );

  const expected = Math.PI * EARTH_RADIUS_KM;

  assertApproximatelyEqual(distance, expected);
});

test("handles the international date line correctly", () => {
  const distance = calculateDistanceKm(
    {
      latitude: 0,
      longitude: 179,
    },
    {
      latitude: 0,
      longitude: -179,
    },
  );

  assertApproximatelyEqual(
    distance,
    222.389853,
    0.001,
  );
});

test("distance cannot be negative", () => {
  const distance = calculateDistanceKm(
    guwahati,
    delhi,
  );

  assert.ok(distance >= 0);
});

test("throws RangeError for invalid coordinates", () => {
  assert.throws(
    () =>
      calculateDistanceKm(
        {
          latitude: 100,
          longitude: 50,
        },
        guwahati,
      ),
    RangeError,
  );
});

test("calculates complete rescue route distance", () => {
  const volunteer = {
    latitude: 0,
    longitude: 0,
  };

  const pickup = {
    latitude: 0,
    longitude: 1,
  };

  const ngo = {
    latitude: 0,
    longitude: 3,
  };

  const route = calculateRescueRouteDistance(
    volunteer,
    pickup,
    ngo,
  );

  assertApproximatelyEqual(
    route.volunteerToPickupKm,
    111.1949266,
    0.0001,
  );

  assertApproximatelyEqual(
    route.pickupToNgoKm,
    222.3898532,
    0.0001,
  );

  assertApproximatelyEqual(
    route.totalDistanceKm,
    333.5847798,
    0.0001,
  );
});

test("returns zero when all locations are identical", () => {
  const route = calculateRescueRouteDistance(
    guwahati,
    guwahati,
    guwahati,
  );

  assert.equal(route.volunteerToPickupKm, 0);
  assert.equal(route.pickupToNgoKm, 0);
  assert.equal(route.totalDistanceKm, 0);
});