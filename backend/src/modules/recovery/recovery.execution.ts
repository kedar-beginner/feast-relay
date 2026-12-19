import { AppError } from "../../errors/AppError.js";

import type {
    DatabaseState,
} from "../../database/database.types.js";

import type {
    Assignment,
} from "../assignments/assignment.types.js";

import {
    createAssignmentInDraft,
} from "../assignments/assignment.creation.js";

import {
    searchRecoveryCandidate,
} from "./recovery.search.js";

import type {
    RecoverySearchResult,
} from "./recovery.search.js";


export type RecoveryExecutionResult =
    | {
        readonly outcome: "RECOVERED";

        readonly originalAssignmentId: string;

        readonly replacement: Assignment;

        readonly requiresManualIntervention: false;

        readonly evaluatedAt: string;
    }

    | {
        readonly outcome: "ALREADY_RECOVERED";

        readonly originalAssignmentId: string;

        readonly replacement: Assignment;

        readonly requiresManualIntervention: false;

        readonly evaluatedAt: string;
    }

    | {
        readonly outcome:
            | "SEARCH_SKIPPED"
            | "STALE_ASSIGNMENT"
            | "NO_REPLACEMENT_FOUND"
            | "FALLBACK_ONLY";

        readonly originalAssignmentId: string;

        readonly replacement: null;

        readonly requiresManualIntervention: boolean;

        readonly decision:
            RecoverySearchResult["decision"];

        readonly matchingOutcome:
            RecoverySearchResult["matchingOutcome"];

        readonly evaluatedAt: string;
    };


export function executeRecoveryInDraft(
    draft: DatabaseState,

    assignmentId: string,

    currentTime: string,
): RecoveryExecutionResult {

    const originalAssignment =
        draft.assignments.get(assignmentId);

    if (!originalAssignment) {
        throw new AppError(
            "Assignment not found",
            404,
        );
    }

    // Return an existing direct replacement on retries.

    for (const assignment of draft.assignments.values()) {

        if (
            assignment.recoveryOfAssignmentId ===
            originalAssignment.id
        ) {
            return {
                outcome: "ALREADY_RECOVERED",

                originalAssignmentId:
                    originalAssignment.id,

                replacement: assignment,

                requiresManualIntervention: false,

                evaluatedAt: currentTime,
            };
        }
    }

    // Evaluate recovery using the transaction's state.

    const searchResult = searchRecoveryCandidate(
        draft,
        assignmentId,
        currentTime,
    );

    if (
        searchResult.outcome !== "REPLACEMENT_FOUND"
    ) {
        return {
            outcome: searchResult.outcome,

            originalAssignmentId:
                originalAssignment.id,

            replacement: null,

            requiresManualIntervention:
                searchResult.requiresManualIntervention,

            decision: searchResult.decision,

            matchingOutcome:
                searchResult.matchingOutcome,

            evaluatedAt: currentTime,
        };
    }

    const candidate = searchResult.replacement;

    if (!candidate) {
        throw new AppError(
            "Recovery candidate is missing",
            500,
        );
    }

    // Create and reserve the replacement atomically.

    const replacement = createAssignmentInDraft(
        draft,

        {
            donationId: originalAssignment.donationId,

            volunteerId: candidate.volunteerId,

            ngoId: candidate.ngoId,
        },

        currentTime,

        {
            recoveryOfAssignmentId:
                originalAssignment.id,
        },
    );

    return {
        outcome: "RECOVERED",

        originalAssignmentId:
            originalAssignment.id,

        replacement,

        requiresManualIntervention: false,

        evaluatedAt: currentTime,
    };
}