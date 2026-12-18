import type {
    Donation,
} from "../donations/donation.types.js";

import type {
    Volunteer,
} from "../volunteers/volunteer.types.js";

import type {
    NgoWithCapacity,
} from "../ngos/ngo.types.js";

import type {
    RescueRouteDistance,
    RescueTimeEstimate,
    DeliveryRiskAssessment,
    TravelTimeConfig,
    DeliveryRiskConfig,
} from "../geospatial/geospatial.types.js";

export const REJECTION_REASONS = [
    "DONATION_NOT_AVAILABLE",
    "DONATION_EXPIRED",
    "DONATION_INVALID_QUANTITY",

    "VOLUNTEER_NOT_AVAILABLE",
    "VOLUNTEER_INSUFFICIENT_CAPACITY",

    "NGO_INACTIVE",
    "NGO_INSUFFICIENT_CAPACITY",
    "NGO_INCOMPATIBLE_FOOD_TYPE",
] as const;

export type RejectionReason =
    (typeof REJECTION_REASONS)[number];

export interface EligibilityResult {
    readonly eligible: boolean;

    readonly reasons: readonly RejectionReason[];
}

export interface RejectedCandidate {
    readonly id: string;

    readonly reasons: readonly RejectionReason[];
}

export interface CandidateFilterResult<T> {
    readonly eligible: readonly T[];

    readonly rejected: readonly RejectedCandidate[];
}

export interface EligibilityInput {
    readonly donation: Donation;

    readonly volunteers: readonly Volunteer[];

    readonly ngos: readonly NgoWithCapacity[];

    readonly currentTime: string;
}

export interface EligibilitySummary {
    readonly totalVolunteers: number;

    readonly totalNgos: number;

    readonly eligibleVolunteers: number;

    readonly eligibleNgos: number;

    readonly originalCombinations: number;

    readonly remainingCombinations: number;

    readonly eliminatedCombinations: number;

    readonly reductionPercentage: number;
}

export interface EligibilityReport {
    readonly donationEligibility: EligibilityResult;

    readonly volunteers: CandidateFilterResult<Volunteer>;

    readonly ngos: CandidateFilterResult<NgoWithCapacity>;

    readonly summary: EligibilitySummary;
}

export interface RescueCandidate {
    readonly donationId: string;

    readonly volunteerId: string;

    readonly ngoId: string;

    readonly route: RescueRouteDistance;

    readonly estimate: RescueTimeEstimate;

    readonly risk: DeliveryRiskAssessment;
}

export interface CandidateGenerationConfig {
    readonly travelTime: TravelTimeConfig;

    readonly deliveryRisk: DeliveryRiskConfig;
}

export interface CandidateGenerationSummary {
    readonly evaluatedCombinations: number;

    readonly feasibleCombinations: number;

    readonly infeasibleCombinations: number;

    readonly distanceCalculations: number;

    readonly naiveDistanceCalculations: number;

    readonly avoidedDistanceCalculations: number;
}

export interface CandidateGenerationResult {
    readonly eligibility: EligibilityReport;

    readonly candidates: Generator<
        RescueCandidate,
        void,
        unknown
    >;

    readonly distanceCalculations: number;
}

export interface ScoringWeights {
    readonly reliability: number;

    readonly distance: number;

    readonly duration: number;

    readonly utilization: number;
}

export interface ScoringConfig {
    readonly weights: ScoringWeights;

    readonly referenceDistanceKm: number;

    readonly referenceDurationMinutes: number;
}

export interface NormalizedFeatures {
    readonly reliability: number;

    readonly distance: number;

    readonly duration: number;

    readonly utilization: number;
}

export interface ScoreContributions {
    readonly reliability: number;

    readonly distance: number;

    readonly duration: number;

    readonly utilization: number;
}

export type RecommendationTier =
    | "PREFERRED"
    | "FALLBACK";

export interface CandidateScore {
    readonly totalScore: number;

    readonly tier: RecommendationTier;

    readonly normalizedFeatures: NormalizedFeatures;

    readonly contributions: ScoreContributions;
}

export interface ScoredCandidate
    extends RescueCandidate {
    readonly score: CandidateScore;
}

export interface CandidateScoringInput {
    readonly candidate: RescueCandidate;

    readonly donationQuantity: number;

    readonly volunteerCapacity: number;
}

export interface MatchingInput
    extends EligibilityInput {
    readonly topK?: number;
}

export interface MatchingConfig {
    readonly generation: CandidateGenerationConfig;

    readonly scoring: ScoringConfig;
}

export interface MatchingSummary
    extends CandidateGenerationSummary {
    readonly preferredCombinations: number;

    readonly fallbackCombinations: number;

    readonly returnedRecommendations: number;

    readonly requestedRecommendations: number;
}

export type MatchingOutcome =
    | "DONATION_INELIGIBLE"
    | "NO_ELIGIBLE_VOLUNTEERS"
    | "NO_ELIGIBLE_NGOS"
    | "NO_FEASIBLE_ROUTE"
    | "FALLBACK_ONLY"
    | "MATCH_FOUND";

export interface MatchingResult {
    readonly donationId: string;

    readonly outcome: MatchingOutcome;

    readonly recommendations:
    readonly ScoredCandidate[];

    readonly eligibility: EligibilityReport;

    readonly summary: MatchingSummary;
}