import type {
    MatchingOutcome,
    RejectionReason,
    ScoredCandidate,
} from "./matching.types.js";

export const REJECTION_MESSAGES: Readonly<
    Record<RejectionReason, string>
> = {
    DONATION_NOT_AVAILABLE:
        "Donation is not available for matching.",

    DONATION_EXPIRED:
        "The delivery deadline has passed.",

    DONATION_INVALID_QUANTITY:
        "Donation quantity is invalid.",

    VOLUNTEER_NOT_AVAILABLE:
        "Volunteer is currently unavailable.",

    VOLUNTEER_INSUFFICIENT_CAPACITY:
        "Vehicle capacity is insufficient.",

    NGO_INACTIVE:
        "NGO is currently inactive.",

    NGO_INSUFFICIENT_CAPACITY:
        "NGO has insufficient remaining capacity.",

    NGO_INCOMPATIBLE_FOOD_TYPE:
        "NGO does not accept this food category.",
};

export const MATCHING_OUTCOME_MESSAGES:
    Readonly<Record<MatchingOutcome, string>> = {
    MATCH_FOUND:
        "Preferred rescue recommendations are available.",

    FALLBACK_ONLY:
        "Only routes with insufficient scheduling buffer are available. Coordinator review is recommended.",

    DONATION_INELIGIBLE:
        "The donation is currently ineligible for matching.",

    NO_ELIGIBLE_VOLUNTEERS:
        "No volunteer satisfies the required constraints.",

    NO_ELIGIBLE_NGOS:
        "No NGO satisfies the required constraints.",

    NO_FEASIBLE_ROUTE:
        "All evaluated rescue routes are projected to miss the delivery deadline.",
};

export function explainRecommendation(
    candidate: ScoredCandidate,
): string[] {
    const explanations: string[] = [];

    const {
        estimate,
        risk,
        score,
    } = candidate;

    const utilizationPercentage =
        score.normalizedFeatures.utilization * 100;

    if (risk.meetsRequiredBuffer) {
        explanations.push(
            "Meets the required scheduling buffer.",
        );
    } else {
        explanations.push(
            "The estimated delivery meets the deadline but has an insufficient scheduling buffer.",
        );
    }

    explanations.push(
        `Estimated road distance is ${estimate.estimatedRoadDistanceKm.toFixed(2)} km.`,
    );

    explanations.push(
        `Estimated rescue duration is ${estimate.totalDurationMinutes.toFixed(1)} minutes.`,
    );

    explanations.push(
        `Uses ${utilizationPercentage.toFixed(1)}% of the vehicle capacity.`,
    );

    if (risk.slackMinutes > 0) {
        explanations.push(
            `Expected to finish ${risk.slackMinutes.toFixed(1)} minutes before the deadline.`,
        );
    } else {
        explanations.push(
            "Expected to finish exactly at the delivery deadline.",
        );
    }

    if (estimate.waitingMinutes > 0) {
        explanations.push(
            `Estimated pickup waiting time is ${estimate.waitingMinutes.toFixed(1)} minutes.`,
        );
    }

    if (risk.requiresIntervention) {
        explanations.push(
            "Coordinator review is recommended before assignment.",
        );
    }

    return explanations;
}