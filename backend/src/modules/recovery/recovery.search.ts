import { AppError } from "../../errors/AppError.js";

import type {
    DatabaseState,
} from "../../database/database.types.js";

import {
    findBestRescuePlans,
} from "../matching/matching.engine.js";

import {
    evaluateRecoveryDecision,
} from "./recovery.decision.js";

import {
    buildRecoveryExclusions,
} from "./recovery.exclusions.js";

type RecoveryDecision =
    ReturnType<typeof evaluateRecoveryDecision>;

type MatchingResult =
    ReturnType<typeof findBestRescuePlans>;

type ReplacementCandidate =
    MatchingResult["recommendations"][number];

export type RecoverySearchOutcome =
    | "SEARCH_SKIPPED"
    | "STALE_ASSIGNMENT"
    | "REPLACEMENT_FOUND"
    | "NO_REPLACEMENT_FOUND"
    | "FALLBACK_ONLY";

export interface RecoverySearchResult {
    assignmentId: string;

    donationId: string;

    outcome: RecoverySearchOutcome;

    decision: RecoveryDecision;

    excludedVolunteerIds: readonly string[];

    excludedNgoIds: readonly string[];

    replacement: ReplacementCandidate | null;

    matchingOutcome: MatchingResult["outcome"] | null;

    requiresManualIntervention: boolean;

    evaluatedAt: string;
}

export function searchRecoveryCandidate(
    state: DatabaseState,
    assignmentId: string,
    currentTime: string,
): RecoverySearchResult {

    const assignment = state.assignments.get(
        assignmentId,
    );

    if (!assignment) {
        throw new AppError(
            "Assignment not found",
            404,
        );
    }

    const donation = state.donations.get(
        assignment.donationId,
    );

    if (!donation) {
        throw new AppError(
            "Donation not found",
            404,
        );
    }

    const previousAssignments = Array.from(
        state.assignments.values(),
    ).filter(
        (item) => item.donationId === donation.id,
    );

    const exclusions = buildRecoveryExclusions(
        donation.id,
        previousAssignments,
    );

    const decision = evaluateRecoveryDecision({
        donation,
        assignment,
        recoveryAttempts: exclusions.recoveryAttempts,
        currentTime,
    });

    const baseResult = {
        assignmentId: assignment.id,

        donationId: donation.id,

        decision,

        excludedVolunteerIds: Array.from(
            exclusions.excludedVolunteerIds,
        ),

        excludedNgoIds: Array.from(
            exclusions.excludedNgoIds,
        ),

        evaluatedAt: currentTime,
    };

    const latestAssignment =
        previousAssignments.at(-1);

    if (latestAssignment?.id !== assignment.id) {
        return {
            ...baseResult,

            outcome: "STALE_ASSIGNMENT",

            replacement: null,

            matchingOutcome: null,

            requiresManualIntervention: false,
        };
    }

    if (!decision.shouldSearchReplacement) {
        return {
            ...baseResult,

            outcome: "SEARCH_SKIPPED",

            replacement: null,

            matchingOutcome: null,

            requiresManualIntervention:
                decision.requiresManualIntervention,
        };
    }

    const volunteers = Array.from(
        state.volunteers.values(),
    ).filter(
        (volunteer) =>
            volunteer.status === "AVAILABLE" &&
            !exclusions.excludedVolunteerIds.has(
                volunteer.id,
            ),
    );

    const ngos = Array.from(
        state.ngos.values(),
    )
        .filter(
            (ngo) =>
                ngo.status === "ACTIVE" &&
                !exclusions.excludedNgoIds.has(
                    ngo.id,
                ),
        )
        .map((ngo) => ({
            ...ngo,

            remainingCapacity:
                ngo.totalCapacity -
                ngo.reservedCapacity -
                ngo.receivedQuantity,
        }));

    const matchingResult = findBestRescuePlans({
        donation,

        volunteers,

        ngos,

        currentTime,

        topK: 1,
    });

    const candidate =
        matchingResult.recommendations[0];

    if (!candidate) {
        return {
            ...baseResult,

            outcome: "NO_REPLACEMENT_FOUND",

            replacement: null,

            matchingOutcome: matchingResult.outcome,

            requiresManualIntervention: true,
        };
    }

    if (candidate.score.tier !== "PREFERRED") {
        return {
            ...baseResult,

            outcome: "FALLBACK_ONLY",

            replacement: null,

            matchingOutcome: matchingResult.outcome,

            requiresManualIntervention: true,
        };
    }

    return {
        ...baseResult,

        outcome: "REPLACEMENT_FOUND",

        replacement: candidate,

        matchingOutcome: matchingResult.outcome,

        requiresManualIntervention: false,
    };
}