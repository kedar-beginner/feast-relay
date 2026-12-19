import type {
    SeededRandom,
} from "./seeded-random.js";

import type {
    SimulationConfig,
} from "./simulation.config.js";


export interface SimulationLocation {

    readonly latitude: number;

    readonly longitude: number;
}


const EARTH_RADIUS_KM = 6371;


function toRadians(
    degrees: number,
): number {

    return degrees * Math.PI / 180;
}


function toDegrees(
    radians: number,
): number {

    return radians * 180 / Math.PI;
}


export function generateSimulationLocation(
    random: SeededRandom,

    geography: SimulationConfig["geography"],
): SimulationLocation {

    const latitude = toRadians(
        geography.centerLatitude,
    );

    const longitude = toRadians(
        geography.centerLongitude,
    );

    const maximumAngularDistance =
        geography.radiusKm / EARTH_RADIUS_KM;


    // Uniform sampling over a spherical cap.

    const angularDistance =
        2 * Math.asin(
            Math.sqrt(random.next()) *
            Math.sin(maximumAngularDistance / 2),
        );


    const bearing =
        2 * Math.PI * random.next();


    const latitudeComponent =
        Math.sin(latitude) *
        Math.cos(angularDistance) +

        Math.cos(latitude) *
        Math.sin(angularDistance) *
        Math.cos(bearing);


    const destinationLatitude =
        Math.asin(
            Math.max(
                -1,
                Math.min(1, latitudeComponent),
            ),
        );


    const destinationLongitude =
        longitude +

        Math.atan2(

            Math.sin(bearing) *
            Math.sin(angularDistance) *
            Math.cos(latitude),

            Math.cos(angularDistance) -
            Math.sin(latitude) *
            Math.sin(destinationLatitude),
        );


    const normalizedLongitude =
        (
            (
                toDegrees(destinationLongitude) +
                540
            ) % 360
        ) - 180;


    return {

        latitude:
            toDegrees(destinationLatitude),

        longitude:
            normalizedLongitude,
    };
}