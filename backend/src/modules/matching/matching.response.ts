import type {
    MatchingResult,
    RejectionReason,
} from "./matching.types.js";

import {
    explainRecommendation,
    MATCHING_OUTCOME_MESSAGES,
    REJECTION_MESSAGES,
} from "./matching.explanation.js";

function round(
    value: number,
    decimals = 2,
): number {
    return Number(value.toFixed(decimals));
}

export function summarizeRejections(
    result: MatchingResult,
) {
    const counts = new Map<
        RejectionReason,
        number
    >();

    function record(
        reason: RejectionReason,
    ): void {
        const previous = counts.get(reason) ?? 0;

        counts.set(reason, previous + 1);
    }

    for (
        const reason of
        result.eligibility.donationEligibility.reasons
    ) {
        record(reason);
    }

    for (
        const volunteer of
        result.eligibility.volunteers.rejected
    ) {
        for (const reason of volunteer.reasons) {
            record(reason);
        }
    }

    for (
        const ngo of
        result.eligibility.ngos.rejected
    ) {
        for (const reason of ngo.reasons) {
            record(reason);
        }
    }

    return Array.from(
        counts.entries(),
    )
        .sort(([first], [second]) =>
            first < second
                ? -1
                : first > second
                    ? 1
                    : 0,
        )
        .map(([code, count]) => ({
            code,

            message: REJECTION_MESSAGES[code],

            count,
        }));
}

export function buildMatchingResponse(
    result: MatchingResult,

    evaluatedAt: string,
) {
    const recommendations =
        result.recommendations.map(
            (candidate, index) => {
                const {
                    score,
                    estimate,
                    risk,
                } = candidate;

                return {
                    rank: index + 1,

                    volunteerId: candidate.volunteerId,

                    ngoId: candidate.ngoId,

                    score: round(score.totalScore),

                    tier: score.tier,

                    riskLevel: risk.riskLevel,

                    riskScore: round(risk.riskScore),

                    meetsRequiredBuffer:
                        risk.meetsRequiredBuffer,

                    requiresIntervention:
                        risk.requiresIntervention,

                    estimatedRoadDistanceKm: round(
                        estimate.estimatedRoadDistanceKm,
                    ),

                    estimatedDurationMinutes: round(
                        estimate.totalDurationMinutes,
                    ),

                    waitingMinutes: round(
                        estimate.waitingMinutes,
                    ),

                    slackMinutes: round(
                        risk.slackMinutes,
                    ),

                    requiredBufferMinutes: round(
                        risk.requiredBufferMinutes,
                    ),

                    capacityUtilizationPercentage:
                        round(
                            score.normalizedFeatures
                                .utilization * 100,
                        ),

                    pickupArrivalAt:
                        estimate.pickupArrivalAt,

                    pickupCompletedAt:
                        estimate.pickupCompletedAt,

                    ngoArrivalAt:
                        estimate.ngoArrivalAt,

                    deliveryCompletedAt:
                        estimate.deliveryCompletedAt,

                    scoreBreakdown: {
                        reliability: round(
                            score.contributions.reliability,
                        ),

                        distance: round(
                            score.contributions.distance,
                        ),

                        duration: round(
                            score.contributions.duration,
                        ),

                        utilization: round(
                            score.contributions.utilization,
                        ),
                    },

                    explanation:
                        explainRecommendation(candidate),
                };
            },
        );

    return {
        donationId: result.donationId,

        evaluatedAt,

        outcome: result.outcome,

        message:
            MATCHING_OUTCOME_MESSAGES[result.outcome],

        recommendations,

        eligibilitySummary: {
            ...result.eligibility.summary,

            reductionPercentage: round(
                result.eligibility.summary
                    .reductionPercentage,
            ),
        },

        matchingSummary: result.summary,

        rejectionSummary:
            summarizeRejections(result),

        estimationMethod: {
            distance: "HAVERSINE_WITH_ROAD_MULTIPLIER",

            travelTime: "CONFIGURABLE_VEHICLE_SPEED",

            risk: "ADAPTIVE_BUFFER_HEURISTIC",
        },
    };
}

export type MatchingResponse = ReturnType<
    typeof buildMatchingResponse
>;