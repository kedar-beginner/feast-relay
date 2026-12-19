import test from "node:test";

import assert from "node:assert/strict";

import {
    SeededRandom,
} from "../src/simulation/seeded-random.js";

import {
    generateSimulationLocation,
} from "../src/simulation/simulation.geo.js";

import {
    DEFAULT_SIMULATION_CONFIG,
} from "../src/simulation/simulation.scenarios.js";


function distanceKm(
    latitude1: number,

    longitude1: number,

    latitude2: number,

    longitude2: number,
): number {

    const radians = Math.PI / 180;

    const dLatitude =
        (latitude2 - latitude1) * radians;

    const dLongitude =
        (longitude2 - longitude1) * radians;

    const a =
        Math.sin(dLatitude / 2) ** 2 +

        Math.cos(latitude1 * radians) *
        Math.cos(latitude2 * radians) *
        Math.sin(dLongitude / 2) ** 2;

    return 6371 * 2 * Math.atan2(
        Math.sqrt(a),

        Math.sqrt(Math.max(0, 1 - a)),
    );
}


test(
    "generated locations should be reproducible",
    () => {

        const first = new SeededRandom(42);

        const second = new SeededRandom(42);

        const geography =
            DEFAULT_SIMULATION_CONFIG.geography;

        for (let i = 0; i < 100; i++) {

            assert.deepEqual(
                generateSimulationLocation(
                    first,
                    geography,
                ),

                generateSimulationLocation(
                    second,
                    geography,
                ),
            );
        }
    },
);


test(
    "generated coordinates should be geographically valid",
    () => {

        const random = new SeededRandom(42);

        for (let i = 0; i < 10000; i++) {

            const location =
                generateSimulationLocation(
                    random,

                    DEFAULT_SIMULATION_CONFIG.geography,
                );

            assert.ok(
                location.latitude >= -90 &&
                location.latitude <= 90,
            );

            assert.ok(
                location.longitude >= -180 &&
                location.longitude < 180,
            );
        }
    },
);


test(
    "all generated locations should remain within configured radius",
    () => {

        const random = new SeededRandom(42);

        const geography =
            DEFAULT_SIMULATION_CONFIG.geography;

        for (let i = 0; i < 10000; i++) {

            const location =
                generateSimulationLocation(
                    random,
                    geography,
                );

            const distance = distanceKm(
                geography.centerLatitude,

                geography.centerLongitude,

                location.latitude,

                location.longitude,
            );

            assert.ok(
                distance <= geography.radiusKm + 1e-6,
            );
        }
    },
);


test(
    "approximately one quarter of points should fall inside half radius",
    () => {

        const random = new SeededRandom(42);

        const geography =
            DEFAULT_SIMULATION_CONFIG.geography;

        const samples = 20000;

        let innerCount = 0;

        for (let i = 0; i < samples; i++) {

            const location =
                generateSimulationLocation(
                    random,
                    geography,
                );

            const distance = distanceKm(
                geography.centerLatitude,

                geography.centerLongitude,

                location.latitude,

                location.longitude,
            );

            if (distance <= geography.radiusKm / 2) {
                innerCount++;
            }
        }

        const observedRatio = innerCount / samples;

        assert.ok(
            observedRatio > 0.23 &&
            observedRatio < 0.27,

            `Unexpected inner area ratio: ${observedRatio}`,
        );
    },
);


test(
    "generated coordinates should handle longitude boundaries",
    () => {

        const random = new SeededRandom(42);

        const geography = {
            centerLatitude: 0,

            centerLongitude: 179.999,

            radiusKm: 10,
        };

        let crossedBoundary = false;

        for (let i = 0; i < 1000; i++) {

            const location =
                generateSimulationLocation(
                    random,
                    geography,
                );

            assert.ok(
                location.longitude >= -180 &&
                location.longitude < 180,
            );

            if (location.longitude < 0) {
                crossedBoundary = true;
            }
        }

        assert.equal(crossedBoundary, true);
    },
);