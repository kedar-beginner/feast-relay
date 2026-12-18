import type {
    Donation,
} from "../donations/donation.types.js";

import type {
    Volunteer,
} from "../volunteers/volunteer.types.js";

import type {
    NgoWithCapacity,
} from "../ngos/ngo.types.js";

import {
    isDonationExpired,
} from "../donations/donation.lifecycle.js";

import type {
    RejectionReason,
    EligibilityResult,
    RejectedCandidate,
    CandidateFilterResult,
    EligibilityInput,
    EligibilityReport,
    EligibilitySummary,
} from "./matching.types.js";

export function evaluateDonationEligibility(
    donation: Pick<
        Donation,
        "status" | "quantity" | "deliveryDeadline"
    >,

    currentTime: string,
): EligibilityResult {
    const reasons: RejectionReason[] = [];

    if (donation.status !== "AVAILABLE") {
        reasons.push("DONATION_NOT_AVAILABLE");
    }

    if (isDonationExpired(donation, currentTime)) {
        reasons.push("DONATION_EXPIRED");
    }

    if (
        !Number.isSafeInteger(donation.quantity) ||
        donation.quantity <= 0
    ) {
        reasons.push("DONATION_INVALID_QUANTITY");
    }

    return {
        eligible: reasons.length === 0,
        reasons,
    };
}

export function evaluateVolunteerEligibility(
    donation: Pick<Donation, "quantity">,

    volunteer: Pick<
        Volunteer,
        "status" | "capacity"
    >,
): EligibilityResult {
    const reasons: RejectionReason[] = [];

    if (volunteer.status !== "AVAILABLE") {
        reasons.push("VOLUNTEER_NOT_AVAILABLE");
    }

    if (
        !Number.isSafeInteger(volunteer.capacity) ||
        volunteer.capacity < donation.quantity
    ) {
        reasons.push(
            "VOLUNTEER_INSUFFICIENT_CAPACITY",
        );
    }

    return {
        eligible: reasons.length === 0,
        reasons,
    };
}

export function evaluateNgoEligibility(
    donation: Pick<
        Donation,
        "quantity" | "foodType"
    >,

    ngo: Pick<
        NgoWithCapacity,
        | "status"
        | "remainingCapacity"
        | "acceptedFoodTypes"
    >,
): EligibilityResult {
    const reasons: RejectionReason[] = [];

    if (ngo.status !== "ACTIVE") {
        reasons.push("NGO_INACTIVE");
    }

    if (
        !Number.isSafeInteger(ngo.remainingCapacity) ||
        ngo.remainingCapacity < donation.quantity
    ) {
        reasons.push(
            "NGO_INSUFFICIENT_CAPACITY",
        );
    }

    if (
        !ngo.acceptedFoodTypes.includes(
            donation.foodType,
        )
    ) {
        reasons.push(
            "NGO_INCOMPATIBLE_FOOD_TYPE",
        );
    }

    return {
        eligible: reasons.length === 0,
        reasons,
    };
}

export function filterCandidates<
    T extends { id: string },
>(
    candidates: readonly T[],

    evaluate: (candidate: T) => EligibilityResult,
): CandidateFilterResult<T> {
    const eligible: T[] = [];

    const rejected: RejectedCandidate[] = [];

    for (const candidate of candidates) {
        const result = evaluate(candidate);

        if (result.eligible) {
            eligible.push(candidate);
        } else {
            rejected.push({
                id: candidate.id,

                reasons: result.reasons,
            });
        }
    }

    return {
        eligible,
        rejected,
    };
}

export function calculateEligibilitySummary(
    totalVolunteers: number,

    totalNgos: number,

    eligibleVolunteers: number,

    eligibleNgos: number,
): EligibilitySummary {
    const originalCombinations =
        totalVolunteers * totalNgos;

    const remainingCombinations =
        eligibleVolunteers * eligibleNgos;

    const eliminatedCombinations =
        originalCombinations -
        remainingCombinations;

    const reductionPercentage =
        originalCombinations === 0
            ? 0
            : (eliminatedCombinations /
                originalCombinations) *
            100;

    return {
        totalVolunteers,

        totalNgos,

        eligibleVolunteers,

        eligibleNgos,

        originalCombinations,

        remainingCombinations,

        eliminatedCombinations,

        reductionPercentage,
    };
}

export function evaluateCandidateEligibility(
    input: EligibilityInput,
): EligibilityReport {
    const {
        donation,
        volunteers,
        ngos,
        currentTime,
    } = input;

    const donationEligibility =
        evaluateDonationEligibility(
            donation,
            currentTime,
        );

    if (!donationEligibility.eligible) {
        return {
            donationEligibility,

            volunteers: {
                eligible: [],
                rejected: [],
            },

            ngos: {
                eligible: [],
                rejected: [],
            },

            summary: calculateEligibilitySummary(
                volunteers.length,
                ngos.length,
                0,
                0,
            ),
        };
    }

    const volunteerResults = filterCandidates(
        volunteers,

        (volunteer) =>
            evaluateVolunteerEligibility(
                donation,
                volunteer,
            ),
    );

    const ngoResults = filterCandidates(
        ngos,

        (ngo) =>
            evaluateNgoEligibility(
                donation,
                ngo,
            ),
    );

    const summary = calculateEligibilitySummary(
        volunteers.length,

        ngos.length,

        volunteerResults.eligible.length,

        ngoResults.eligible.length,
    );

    return {
        donationEligibility,

        volunteers: volunteerResults,

        ngos: ngoResults,

        summary,
    };
}