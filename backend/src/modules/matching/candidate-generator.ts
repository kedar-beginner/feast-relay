import {
    calculateDistanceKm,
} from "../geospatial/distance.js";

import {
    estimateRescueTimeFromDistances,
} from "../geospatial/travel-time.js";

import {
    assessDeliveryRisk,
} from "../geospatial/delivery-risk.js";

import {
    DEFAULT_TRAVEL_TIME_CONFIG,
} from "../geospatial/travel-time.config.js";

import {
    DEFAULT_DELIVERY_RISK_CONFIG,
} from "../geospatial/delivery-risk.config.js";

import {
    evaluateCandidateEligibility,
} from "./eligibility.js";

import type {
    EligibilityInput,
    RescueCandidate,
    CandidateGenerationConfig,
    CandidateGenerationResult,
    CandidateGenerationSummary,
} from "./matching.types.js";

import type {
    RescueRouteDistance,
} from "../geospatial/geospatial.types.js";

export const DEFAULT_CANDIDATE_GENERATION_CONFIG:
    CandidateGenerationConfig = {
    travelTime: DEFAULT_TRAVEL_TIME_CONFIG,

    deliveryRisk: DEFAULT_DELIVERY_RISK_CONFIG,
};

export function generateRescueCandidates(
    input: EligibilityInput,

    config: CandidateGenerationConfig =
        DEFAULT_CANDIDATE_GENERATION_CONFIG,
): CandidateGenerationResult {
    const eligibility =
        evaluateCandidateEligibility(input);

    const { donation, currentTime } = input;

    const volunteers =
        eligibility.volunteers.eligible;

    const ngos =
        eligibility.ngos.eligible;

    if (
        !eligibility.donationEligibility.eligible ||
        volunteers.length === 0 ||
        ngos.length === 0
    ) {
        return {
            eligibility,

            candidates: emptyCandidates(),

            distanceCalculations: 0,
        };
    }

    const volunteerLegs = volunteers.map(
        (volunteer) => ({
            volunteer,

            distanceKm: calculateDistanceKm(
                volunteer,
                donation,
            ),
        }),
    );

    const ngoLegs = ngos.map(
        (ngo) => ({
            ngo,

            distanceKm: calculateDistanceKm(
                donation,
                ngo,
            ),
        }),
    );

    function* generate(): Generator<
        RescueCandidate,
        void,
        unknown
    > {
        for (const volunteerLeg of volunteerLegs) {
            for (const ngoLeg of ngoLegs) {
                const route: RescueRouteDistance = {
                    volunteerToPickupKm:
                        volunteerLeg.distanceKm,

                    pickupToNgoKm:
                        ngoLeg.distanceKm,

                    totalDistanceKm:
                        volunteerLeg.distanceKm +
                        ngoLeg.distanceKm,
                };

                const estimate =
                    estimateRescueTimeFromDistances(
                        {
                            route,

                            vehicleType:
                                volunteerLeg.volunteer.vehicleType,

                            currentTime,

                            pickupAvailableAt:
                                donation.pickupAvailableAt,
                        },
                        config.travelTime,
                    );

                const risk = assessDeliveryRisk(
                    {
                        currentTime,

                        deliveryDeadline:
                            donation.deliveryDeadline,

                        deliveryCompletedAt:
                            estimate.deliveryCompletedAt,
                    },
                    config.deliveryRisk,
                );

                yield {
                    donationId: donation.id,

                    volunteerId:
                        volunteerLeg.volunteer.id,

                    ngoId: ngoLeg.ngo.id,

                    route,

                    estimate,

                    risk,
                };
            }
        }
    }

    return {
        eligibility,

        candidates: generate(),

        distanceCalculations:
            volunteerLegs.length + ngoLegs.length,
    };
}

function* emptyCandidates(): Generator<
    RescueCandidate,
    void,
    unknown
> {
    return;
}

export function summarizeCandidateGeneration(
    result: CandidateGenerationResult,
): CandidateGenerationSummary {
    let evaluatedCombinations = 0;

    let feasibleCombinations = 0;

    let infeasibleCombinations = 0;

    for (const candidate of result.candidates) {
        evaluatedCombinations++;

        if (candidate.risk.isFeasible) {
            feasibleCombinations++;
        } else {
            infeasibleCombinations++;
        }
    }

    const naiveDistanceCalculations =
        evaluatedCombinations * 2;

    return {
        evaluatedCombinations,

        feasibleCombinations,

        infeasibleCombinations,

        distanceCalculations:
            result.distanceCalculations,

        naiveDistanceCalculations,

        avoidedDistanceCalculations:
            naiveDistanceCalculations -
            result.distanceCalculations,
    };
}